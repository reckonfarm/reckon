import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase'
import { getOnHandOnce } from '@/lib/morning/place'
import { fmtDay, fmtTime, todayKey, dayKey } from '@/lib/jobs/format'
import { lotLabel } from '@/lib/herd'
import { getRanchLots } from '@/lib/herd-lots'
import RepeatLastCard, { type LastFeeding } from './RepeatLastCard'
import { effective } from '@/lib/ledger-effective'

// The feedings the ranch repeats, resolved to words (bunch label, place name,
// when) and handed to the client card. RLS-scoped read on the user-scoped
// client; nothing → renders nothing (no empty state pretending to be a
// shortcut).
//
// Block 33 (ruling 3): every regularly fed bunch, not only the last feeding.
// A bunch fed at least twice in the last fourteen days is being fed regularly,
// and its latest feeding is offered; the last feeding of all is offered
// whatever it was, so the card never loses the one thing it always did. Up to
// four rows, newest first — more than that is a list, not a shortcut.

const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const REGULAR_DAYS = 14
const REGULAR_MIN = 2
const ROWS = 4
const regularFloor = () => new Date(Date.now() - REGULAR_DAYS * 86_400_000).toISOString()

function whenLabel(iso: string): string {
  const day = dayKey(iso)
  const today = todayKey()
  const yesterday = dayKey(Date.now() - 86_400_000)
  const t = fmtTime(iso)
  if (day === today) return `today ${t}`
  if (day === yesterday) return `yesterday ${t}`
  return `${fmtDay(iso)} ${t}`
}

// Block 59 (ruling 2): WHEN IT HAS BEEN FED TODAY, TODAY SAYS WHO. An owner who
// comes back after the hand fed reads the name, the time, the bales, the bunch,
// the place and what is on hand without a tap. Two small reads ride with the
// ones this card already made, inside its own streamed box — the names of the
// people who fed today, and the on-hand number the place card above already
// read (shared, lib/morning/place). Nothing here holds the first byte.

interface Row { id: string; ts: string; user_id: string; payload: Record<string, unknown> }

export default async function RepeatLastFeeding({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const floor = regularFloor()
  const { data } = await effective(supabase   // Block 5B: feedings that STAND
    .from('events')
    .select('id, ts, user_id, payload')
    .eq('type', 'hay_fed')
    .eq('payload->>source', 'manual'))
    .gte('ts', floor)
    .order('ts', { ascending: false })
    .limit(300)
  let rows = ((data ?? []) as Row[]).filter(r => num(r.payload.bales) != null)
  if (rows.length === 0) {
    // Nothing in the window: the last feeding of all, however old (the card as it always was).
    const { data: last } = await effective(supabase.from('events').select('id, ts, user_id, payload').eq('type', 'hay_fed').eq('payload->>source', 'manual')).order('ts', { ascending: false }).limit(1)
    rows = ((last ?? []) as Row[]).filter(r => num(r.payload.bales) != null)
  }
  if (rows.length === 0) return null

  // The latest feeding per bunch, and how many times each bunch was fed in the window.
  const perLot = new Map<string, { latest: Row; times: number }>()
  for (const r of rows) {
    const lot = str(r.payload.herd_lot_id)
    if (!lot) continue
    const e = perLot.get(lot)
    if (e) e.times += 1; else perLot.set(lot, { latest: r, times: 1 })
  }
  const chosen = new Map<string, Row>()
  chosen.set(rows[0].id, rows[0])
  const today = todayKey()
  // A bunch fed today is on the card today, fed regularly or not: who fed it is the news.
  for (const { latest, times } of perLot.values()) if (times >= REGULAR_MIN || dayKey(latest.ts) === today) chosen.set(latest.id, latest)
  const list = [...chosen.values()].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, ROWS)

  const placeIds = [...new Set(list.map(r => str(r.payload.place_id)).filter((v): v is string => !!v))]
  const fedToday = list.filter(r => dayKey(r.ts) === today)
  const others = [...new Set(fedToday.map(r => r.user_id).filter(id => id && id !== userId))]
  const [placesRes, lots, peopleRes, onHand] = await Promise.all([
    placeIds.length ? supabase.from('places').select('id, name').in('id', placeIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    getRanchLots(supabase),   // the RANCH's lots (Block 4A)
    // The same names the record shows (lib/activity): the rows are the ranch's own, read through RLS above.
    others.length ? createServiceClient().from('profiles').select('id, display_name, email').in('id', others) : Promise.resolve({ data: [] as { id: string; display_name: string | null; email: string | null }[] }),
    fedToday.length ? getOnHandOnce(supabase).catch(() => null) : Promise.resolve(null),
  ])
  const people = new Map(((peopleRes.data ?? []) as { id: string; display_name: string | null; email: string | null }[]).map(p => [p.id, p.display_name?.trim() || p.email || 'Someone on the ranch']))
  const who = (id: string) => (id === userId ? 'You' : people.get(id) ?? 'Someone on the ranch')
  const placeNames = new Map(((placesRes.data ?? []) as { id: string; name: string }[]).map(p => [p.id, p.name]))

  const feedings: LastFeeding[] = list.map(r => {
    const placeId = str(r.payload.place_id), lotId = str(r.payload.herd_lot_id)
    const lot = lotId ? lots.find(l => l.id === lotId) : undefined
    const placeName = placeId ? placeNames.get(placeId) ?? null : null
    return { id: r.id, bales: num(r.payload.bales)!, lotId: lot ? lotId : null, lotLabel: lot ? lotLabel(lot) : null, placeId: placeName ? placeId : null, placeName, whenLabel: whenLabel(r.ts), fedToday: dayKey(r.ts) === today ? { who: who(r.user_id), time: fmtTime(r.ts) } : null }
  })
  return <RepeatLastCard feedings={feedings} onHand={onHand?.bales ?? null} />
}
