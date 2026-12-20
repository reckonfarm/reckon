import type { NextRequest } from 'next/server'
import { sessionUser } from '@/lib/auth-user'
import { createServiceClient } from '@/lib/supabase'
import { resolveRanchId } from '@/lib/ranch-membership'

// POST /api/opened  { day: 'YYYY-MM-DD', ranch_id?: uuid, installed?: boolean }
//
// Block 55: one small fact — this person opened the app on this ranch day. Not
// a record a person made, so it is not in the outbox; the phone keeps its own
// short list of unsent days (lib/app-opens.ts) and nothing is ever shown.
//
// The person comes from the session, never the body. The rules — a ranch the
// person is not on, a future day, a day more than 40 days back — live in ONE
// place, record_app_open() (migration 076); this route relays its answer:
//   200 { ok: true, ranch_id, day }        kept
//   200 { ok: false, reason: 'no_ranch' }  signed in, on no ranch: nothing to keep
//   400                                    not a day, or not a ranch id
//   401                                    no session — the phone keeps the day
//   403 { reason: 'not_on_this_ranch' }
//   422 { reason: 'future_day' | 'too_old' }
//   503 { reason: 'not_ready' }            the database has no 076 yet, or did
//                                          not answer — the phone keeps the day
// app_opens has RLS on and no policy, so the write is the service role's, after
// the session is proven. sessionUser, so the isolation suite can reach it.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const REFUSED: Record<string, number> = { not_on_this_ranch: 403, future_day: 422, too_old: 422, missing: 400 }

export async function POST(req: NextRequest) {
  try {
    const session = await sessionUser(req)
    if (!session) return Response.json({ ok: false, reason: 'not_signed_in' }, { status: 401 })

    const body = await req.json().catch(() => null) as Record<string, unknown> | null
    const day = body && typeof body.day === 'string' && DAY_RE.test(body.day) && !Number.isNaN(Date.parse(`${body.day}T12:00:00Z`)) ? body.day : null
    if (!body || !day) return Response.json({ ok: false, reason: 'bad_day' }, { status: 400 })
    if (body.ranch_id != null && !(typeof body.ranch_id === 'string' && UUID_RE.test(body.ranch_id))) {
      return Response.json({ ok: false, reason: 'bad_ranch' }, { status: 400 })
    }

    // No ranch named: the person's own, read under RLS on their own client.
    const ranchId = typeof body.ranch_id === 'string' ? body.ranch_id.toLowerCase() : await resolveRanchId(session.supabase, session.user.id)
    if (!ranchId) return Response.json({ ok: false, reason: 'no_ranch' })

    const { data, error } = await createServiceClient().rpc('record_app_open', {
      p_ranch: ranchId, p_user: session.user.id, p_day: day, p_installed: body.installed === true,
    })
    if (error || !data || typeof data !== 'object') return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })

    const answer = data as { ok?: boolean; reason?: string }
    if (answer.ok !== true) {
      const reason = typeof answer.reason === 'string' ? answer.reason : 'refused'
      return Response.json({ ok: false, reason }, { status: REFUSED[reason] ?? 422 })
    }
    return Response.json({ ok: true, ranch_id: ranchId, day })
  } catch {
    return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
  }
}
