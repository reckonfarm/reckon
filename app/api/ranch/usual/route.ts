import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { sessionUser } from '@/lib/auth-user'
import { resolveRanchId } from '@/lib/ranch-membership'
import { getHayLedger } from '@/lib/hay/queries'
import { explainOnHand } from '@/lib/hay/explain'
import { EVERY_WORDS, USUAL_OK_TYPE, USUAL_TYPE, isEvery } from '@/lib/hay/usual'
import { LIMITS, parseCreatedAt, ValidationError } from '@/lib/manual-log'
import { dayKey, ranchYearStart, todayKey } from '@/lib/jobs/format'
import { getRanchLots } from '@/lib/herd-lots'
import { bunchLabel, lotLabel } from '@/lib/herd'

// GET  /api/ranch/usual → { usuals, lastCount, today }
// POST /api/ranch/usual
//   { id?, action: 'set',  herd_lot_id: uuid | null, bales, every: 1|2|3, from: 'YYYY-MM-DD' }
//   { id?, action: 'stop', herd_lot_id: uuid | null, from: 'YYYY-MM-DD' }
//   { id?, action: 'ok',   herd_lot_ids: (uuid | null)[] }          — "Still right"
//
// The usual is a PLAN (Block 66), stored the way the turnout date is: an events
// row of its own type, on the caller's own client, so 043's membership policy
// is the whole gate — it lands on the ranch he belongs to or it does not land.
// sessionUser, so the isolation suite can reach it with a Bearer token.
//
// The phone's outbox posts here (its `endpoint`), so a usual can be set with no
// signal: the id is minted on the phone, a replay of the same id is answered
// 200 with the row that already landed, and nothing about the outbox changed.
//
// A change never supersedes the row before it: the earlier amount is still the
// usual for the days before the new row's `from` (lib/hay/usual reads the row
// in force on each day). "Starting when?" may reach back to the last hay count
// and no further — the count already settled everything before it.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const COLS = 'id, type, ts, created_at, payload, ingested_at'
const shortDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export async function GET(req: NextRequest) {
  const session = await sessionUser(req)
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const [ledger, lots] = await Promise.all([
    getHayLedger(session.supabase, { sinceWithoutBaseline: ranchYearStart() }),
    getRanchLots(session.supabase, session.user.id).catch(() => []),
  ])
  return NextResponse.json({
    usuals: ledger.usual.live.map(u => ({ herd_lot_id: u.lotId, label: u.label, bales: u.bales, every: u.every, from: u.from })),
    // The bunches a usual can be set for — name · class · head, never just a name.
    lots: lots.map(l => ({ id: l.id, label: lotLabel(l), detail: bunchLabel(l) })),
    lastCount: ledger.summary.baseline?.asOf ?? null,
    today: todayKey(),
  })
}

export async function POST(req: NextRequest) {
  const session = await sessionUser(req)
  if (!session) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const { supabase, user } = session

  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  const action = body.action
  if (action !== 'set' && action !== 'stop' && action !== 'ok') return NextResponse.json({ error: 'action must be set, stop or ok' }, { status: 400 })

  const id = typeof body.id === 'string' && UUID_RE.test(body.id) ? body.id.toLowerCase() : null
  if (body.id != null && !id) return NextResponse.json({ error: 'id must be a uuid' }, { status: 400 })
  let madeAt: string
  try { madeAt = parseCreatedAt(body.created_at) } catch (e) {
    if (e instanceof ValidationError) return NextResponse.json({ error: e.message }, { status: 400 })
    throw e
  }

  const ranchId = await resolveRanchId(supabase, user.id)
  if (!ranchId) return NextResponse.json({ error: 'You are not on a ranch yet, so there is nowhere to keep this. Accept your invitation, or set up your ranch first.', code: 'no_ranch' }, { status: 409 })

  // The bunches named, read on the caller's client: another ranch's is simply not found.
  const named: (string | null)[] = action === 'ok'
    ? (Array.isArray(body.herd_lot_ids) ? body.herd_lot_ids : []).map(v => (v == null || v === '' ? null : v)) as (string | null)[]
    : [body.herd_lot_id == null || body.herd_lot_id === '' ? null : body.herd_lot_id as string]
  if (named.length === 0) return NextResponse.json({ error: 'Say which usual feeding is still right.' }, { status: 400 })
  if (named.some(v => v !== null && (typeof v !== 'string' || !UUID_RE.test(v)))) return NextResponse.json({ error: 'herd_lot_id must be a uuid or null' }, { status: 400 })
  const lotIds = named.filter((v): v is string => v !== null)
  const heads: Record<string, number> = {}
  if (lotIds.length) {
    const { data: lots } = await supabase.from('herd_lots').select('id, head_count, retired_at, deleted_at').eq('ranch_id', ranchId).in('id', lotIds)
    const live = ((lots ?? []) as { id: string; head_count: number | null; retired_at: string | null; deleted_at: string | null }[]).filter(l => !l.retired_at && !l.deleted_at)
    if (live.length !== new Set(lotIds).size) return NextResponse.json({ error: 'That bunch is not on your ranch.' }, { status: 400 })
    for (const l of live) heads[l.id] = l.head_count ?? 0
  }

  let type: string, payload: Record<string, unknown>
  if (action === 'ok') {
    type = USUAL_OK_TYPE
    payload = { source: 'manual', schema_version: 1, herd_lot_ids: named, heads }
  } else {
    const today = todayKey()
    const from = body.from == null || body.from === '' ? today : body.from
    if (typeof from !== 'string' || !DAY_RE.test(from) || Number.isNaN(new Date(`${from}T12:00:00Z`).getTime())) return NextResponse.json({ error: 'Starting when? Pick a day.' }, { status: 400 })
    // "Today" on a phone near midnight may be the ranch's tomorrow by a few minutes; anything later is a typo.
    if (from > dayKey(Date.now() + 86_400_000)) return NextResponse.json({ error: 'The usual starts today or earlier — pick a day that has already come.' }, { status: 400 })
    const ledger = await getHayLedger(supabase, { sinceWithoutBaseline: ranchYearStart() })
    const lastCount = ledger.summary.baseline?.asOf ?? null
    if (lastCount && from < lastCount) return NextResponse.json({ error: `Your hay was counted ${shortDay(lastCount)}, and that count already settled the days before it. Pick ${shortDay(lastCount)} or later.` }, { status: 400 })
    let bales = 0, every: 1 | 2 | 3 = 1
    if (action === 'set') {
      if (typeof body.bales !== 'number' || !Number.isInteger(body.bales) || body.bales < LIMITS.bales.min || body.bales > LIMITS.bales.max) return NextResponse.json({ error: `Bales must be a whole number, ${LIMITS.bales.min}–${LIMITS.bales.max.toLocaleString('en-US')}.` }, { status: 400 })
      if (!isEvery(body.every)) return NextResponse.json({ error: `How often? ${Object.values(EVERY_WORDS).join(', ')}.` }, { status: 400 })
      bales = body.bales; every = body.every
    }
    type = USUAL_TYPE
    payload = { source: 'manual', schema_version: 1, herd_lot_id: named[0], bales, every, from, head_at: named[0] ? heads[named[0]] ?? null : null }
  }

  const answer = async () => {
    // What the plan now makes of the hay — the same balance line a feeding's receipt leads with.
    try {
      const o = (await getHayLedger(supabase, { sinceWithoutBaseline: ranchYearStart() })).summary.onHand
      return { lines: o ? [explainOnHand(o).balance, explainOnHand(o).equation] : [] }
    } catch { return { lines: [] } }
  }

  const { data: row, error } = await supabase.from('events').insert({
    ...(id ? { id } : {}),
    user_id: user.id,
    ranch_id: ranchId,
    device_id: null,
    type,
    ts: madeAt,            // set when the phone made it, signal or none
    created_at: madeAt,
    schema_version: 1,
    payload,
  }).select(COLS).single()

  if (error || !row) {
    if (error?.code === '23505' && id) {
      const { data: existing } = await supabase.from('events').select(COLS).eq('id', id).maybeSingle()
      if (existing) return NextResponse.json({ event: existing, duplicate: true, consequence: await answer() }, { status: 200 })
    }
    return NextResponse.json({ error: 'That could not be kept just now.' }, { status: 500 })
  }
  return NextResponse.json({ event: row, consequence: await answer() }, { status: 201 })
}
