import type { SupabaseClient } from '@supabase/supabase-js'
import { dayKey } from '@/lib/jobs/format'
import { lotLabel, type LotClass } from '@/lib/herd'
import { effective } from '@/lib/ledger-effective'
import { NO_USUAL, SKIP_TYPE, USUAL_OK_TYPE, USUAL_TYPE, dayAdd, isEvery, readUsual, usualKey, type UsualLot, type UsualOk, type UsualRead, type UsualRow } from './usual'

// ─── Hay ledger — the operator's own hay lines, added up honestly ─────────────
//
// Typed functions over a passed-in SupabaseClient (user-scoped SSR client on
// pages → RLS exercised; service client in scripts), the lib/detections/
// queries doctrine: the query layer is the API, a route handler later is just
// transport. Returns empty on error, never throws — /home must render.
//
// Pure derivation over manual events (payload->>source = 'manual'):
//   bales_stacked {count}          → hay in
//   hay_fed       {bales}          → hay out
//   hay_inventory {bales, as_of}   → a counted baseline ("N bales on hand as of D")
// No table, no migration. NOTHING here is a hay marketplace concern — the
// hay_* tables and lib/hay-service.ts are radar/listings and untouched.
//
// Provenance on every number (jobs doctrine): a total says how many entries
// stand behind it; a rate says how many of its window's days actually had an
// entry. Hay ON HAND is NEVER stacked − fed alone — the logs can't know what
// was in the stack before logging started. It exists only when a counted
// baseline does, and it is labeled with that baseline's date.

export const HAY_EVENT_TYPES = ['bales_stacked', 'hay_fed', 'hay_inventory'] as const
export type HayEventType = (typeof HAY_EVENT_TYPES)[number]

export interface HayEntry {
  id: string
  type: HayEventType
  ts: string                 // ISO — when it happened (operator-stated)
  bales: number              // count | bales | bales — the one number every line carries
  place_id: string | null
  herd_lot_id: string | null // hay_fed only
  as_of: string | null       // hay_inventory only, 'YYYY-MM-DD' ranch day
  made?: string | null       // ISO — when the record was made on the phone (events.created_at); breaks a tie on ts
  /** Block 66: a day filled by the usual — nobody recorded it. Only lib/hay/usual makes these, and any total that says "recorded" or counts entries leaves them out. */
  assumed?: true
}

export interface Provenanced {
  bales: number
  entries: number
}

export interface BurnRate {
  balesPerDay: number        // bales fed ÷ windowDays — a rate over the WHOLE window
  windowDays: number         // 14
  daysWithEntries: number    // of those 14, how many had at least one hay_fed line
  bales: number              // bales fed inside the window
  entries: number
  from: string               // ranch-day keys bounding the window
  to: string
}

export interface Baseline {
  bales: number
  asOf: string               // 'YYYY-MM-DD'
  loggedAt: string           // ISO ts of the hay_inventory entry
  /** Block 58. 'moment': the count was logged for its own day, so it is the hay
   *  at that instant and only later work moves it. 'day': it was logged for a
   *  day other than its own timestamp's, so there is no clock time to cut on
   *  and that whole day's work counts as after it. */
  cut: 'moment' | 'day'
}

export interface OnHand {
  bales: number              // baseline + stackedSince − fedSince − byUsual, "since" = afterCount (may go negative — say so, don't hide it)
  baseline: Baseline
  stackedSince: Provenanced
  fedSince: Provenanced      // RECORDED feeding only
  /** Block 66: bales the usual filled since the count, and on how many days. Zero with no usual. */
  byUsual: { bales: number; days: number }
  /** Block 66: true when any assumed day is in `bales` — every screen then says "about". */
  about: boolean
  /** Block 66: set when a usual has gone unanswered past USUAL_STOP_DAYS — the number stopped moving on this day. */
  stalledAsOf: string | null
}

// A run-out date is a PROJECTION, never a fact. It exists only when a counted
// baseline exists AND the trailing window has feeding on at least
// MIN_WINDOW_FEED_DAYS of its days AND the answer is no more than
// MAX_RUNOUT_DAYS out — and it always carries its basis. Anything less gets
// the on-hand number and NOT_ENOUGH_FEEDING: no date, no days.
export interface RunOut {
  date: string               // 'YYYY-MM-DD' ranch day the stack reaches zero at this rate
  daysLeft: number           // onHand ÷ balesPerDay, rounded down
  basis: {
    balesPerDay: number
    windowDays: number
    daysWithEntries: number  // of the window — the gate
    feedDaysLogged: number   // distinct feeding days since the count
    onHandBales: number
    baselineAsOf: string
    /** Block 66: the rate is the usual's own bales a day — he told us; no window, no gate. */
    byUsual?: true
    /** Block 66 (PK, Dec 19): with a usual, the recorded 14-day rate of feeding that did NOT stand in for a usual day
     *  (bunches with no usual; no-bunch feeding with no no-bunch usual), when it passes the 5-of-14 gate. It is inside
     *  `balesPerDay`; `daysWithEntries` and `windowDays` are then its own. Absent → the usual's rate stands alone. */
    added?: { balesPerDay: number; usualPerDay: number }
  }
  withheld?: undefined
}

export type RunOutVerdict =
  | RunOut
  | { date?: undefined; withheld: 'no_baseline' | 'not_enough_feeding' | 'nothing_left' | 'usual_unanswered' }

export interface HaySummary {
  stacked: Provenanced | null
  fed: (Provenanced & { days: number; first: string; last: string }) | null
  burnRate: BurnRate | null  // null when nothing was fed in the trailing window
  range: { from: string; to: string } | null   // ISO ts of first/last hay line of any kind
  baseline: Baseline | null
  onHand: OnHand | null      // only with a baseline — never from logs alone
  runOut: RunOutVerdict      // a date only when the gates pass; otherwise says which gate held it
}

export interface HayLedger {
  entries: HayEntry[]        // the count that stands and every line since it, oldest first — the balance
  /** Block 58b: every standing feeding of the last RATE_LOOKBACK_DAYS, before
   *  the count or after it. The rates read this and nothing else does — a
   *  feeding before the count never moves the balance. */
  feeding: HayEntry[]
  /** Block 66: the usual — its assumed days (flagged, never in `entries` or `feeding`), the usuals in force, and what they ask. NO_USUAL on a ranch with none. */
  usual: UsualRead
  summary: HaySummary
}

export const BURN_WINDOW_DAYS = 14
/** Block 58b: how far back the rates may read feeding, count or no count. The
 *  recent rate uses the last BURN_WINDOW_DAYS of it; the turnout plan looks
 *  for its worst fourteen days anywhere in it. Claude's number, PK's to move. */
export const RATE_LOOKBACK_DAYS = 180
/** Block 58: the run-out gate. A rate divided over fourteen days needs feeding
 *  on at least this many of them — one feeding day in fourteen once said
 *  3,472 days left. */
export const MIN_WINDOW_FEED_DAYS = 5
/** Block 58: a run-out further out than this is not an answer; it never renders. */
export const MAX_RUNOUT_DAYS = 400
/** Distinct feeding days under which the turnout plan (lib/hay/plan) says it
 *  will sharpen. No longer the run-out gate — that is MIN_WINDOW_FEED_DAYS. */
export const MIN_FEED_DAYS = 7
/** The one line every surface shows in place of a date or a days-left. */
export const NOT_ENOUGH_FEEDING = 'Not enough recent feeding to say how long.'

const EMPTY: HayLedger = {
  entries: [],
  feeding: [],
  usual: NO_USUAL,
  summary: { stacked: null, fed: null, burnRate: null, range: null, baseline: null, onHand: null, runOut: { withheld: 'no_baseline' } },
}

interface EventRow {
  id: string
  type: string
  ts: string
  created_at?: string | null
  payload: Record<string, unknown> | null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

function toEntry(r: EventRow): HayEntry | null {
  const p = r.payload ?? {}
  if (p.source !== 'manual') return null
  let bales: number | null = null
  let as_of: string | null = null
  switch (r.type) {
    case 'bales_stacked': bales = num(p.count); break
    case 'hay_fed':       bales = num(p.bales); break
    case 'hay_inventory': bales = num(p.bales); as_of = str(p.as_of); if (!as_of) return null; break
    default: return null
  }
  if (bales == null) return null
  return {
    id: r.id,
    type: r.type as HayEventType,
    ts: r.ts,
    bales,
    place_id: str(p.place_id),
    herd_lot_id: str(p.herd_lot_id),
    as_of,
    made: r.created_at ?? null,
  }
}

// Hard cap on one ledger read. PostgREST silently truncates at 1,000 anyway;
// saying it out loud keeps the truncation a known quantity (a daily feeding
// line for a year is ~200 rows). Block 58b reads RATE_LOOKBACK_DAYS of
// feeding even when the count is this morning's, so the read is NEWEST FIRST:
// past the cap it is the oldest lines that fall off — the far end of the
// rate's history — never today's feeding.
export const HAY_ROW_CAP = 1000

// Reads the hay lines (RLS-scoped by the caller's client) and derives the
// summary. `now` fixes the burn-rate window (tests pass it; pages let it
// default).
//
// THE WINDOW IS THE COUNT, NOT THE CALENDAR (Block 9). Every call site used to
// pass a ranch-year floor of January 1, and on January 1 that silently threw
// away the winter. The baseline was exempt — read on its own and merged back —
// but the feeding was not, so a November count kept anchoring the arithmetic
// while the November and December feeding it was supposed to be reduced by
// vanished. Measured against summarizeHay: a 400-bale count on Nov 15, 98
// bales fed across Nov–Dec, 10 fed in January, read on Jan 5 — the whole
// ledger says 292 on hand and a run-out of Apr 22; floored at Jan 1 it says
// 390 on hand and withholds the date for thin feeding. Overstated by the
// entire Nov–Dec feed, in the one season the number matters.
//
// So the floor is the count that stands: the BALANCE reads the whole ledger
// back to the last count and no further. That is the same window the on-hand
// arithmetic uses ("+ added − fed since that count" — afterCount, below), so
// the read and the equation agree by construction, and nothing resets at
// midnight on New Year's Eve.
//
// A COUNT CORRECTS THE BALANCE. IT DOES NOT ERASE HOW FAST WE FEED (Block 58b,
// PK Dec 16 — reverses Block 9 on this point only). The rates used to be worked
// from the same cut, so the morning after a man counted his stack the app had
// no feeding to its name and said "Not enough recent feeding to say how long."
// for five more feeding days. The one read now reaches back RATE_LOOKBACK_DAYS
// as well, and hands the feeding in that span to the rates as `feeding` —
// same query, same correction chain. `entries` is still the count and what
// came after it, to the line.
//
// `sinceWithoutBaseline` is the fallback floor, used ONLY when no count exists
// at all. There is no on-hand to get wrong in that case — only the stacked and
// fed totals, which are display figures the card labels with their own start
// date — and it keeps the read bounded on a ranch that has never counted.
export async function getHayLedger(
  supabase: SupabaseClient,
  opts: { sinceWithoutBaseline?: string; now?: number } = {},
): Promise<HayLedger> {
  try {
    // Block 5B: through the correction chain — a superseded line does not count,
    // its replacement does; a void counts for nothing. Never applied twice.
    const hay = () => effective(supabase
      .from('events')
      .select('id, type, ts, created_at, payload')
      .in('type', [...HAY_EVENT_TYPES])
      .eq('payload->>source', 'manual'))

    // The anchor first, so the floor can be its day. Ordered exactly the way
    // standingCount picks the baseline — latest as_of, then latest work time,
    // then latest made, then id — so the row that sets the floor is the row
    // that anchors the arithmetic. A correction to a count is followed here too: `effective`
    // returns the count that currently stands, not the one it replaced.
    const { data: anchorRows } = await effective(supabase
      .from('events')
      .select('id, type, ts, created_at, payload')
      .eq('type', 'hay_inventory')
      .eq('payload->>source', 'manual'))
      .order('payload->>as_of', { ascending: false })
      .order('ts', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(1)
    const anchor = ((anchorRows ?? []) as EventRow[])[0] ?? null
    const anchorAsOf = anchor ? str((anchor.payload ?? {}).as_of) : null

    // Read from the day BEFORE the count and let afterCount do the exact cut
    // below: the floor is a UTC instant and the count is a ranch day, and
    // half a day of slack is cheaper than dropping a real feeding to a
    // timezone edge.
    const floor = anchorAsOf
      ? new Date(Date.parse(`${anchorAsOf}T00:00:00Z`) - 86_400_000).toISOString()
      : opts.sinceWithoutBaseline
    // One read for both lists: back to the balance's floor or the rates'
    // look-back, whichever is earlier (a day of slack, as above).
    const nowMs = opts.now ?? Date.now()
    const rateFloor = new Date(nowMs - (RATE_LOOKBACK_DAYS + 1) * 86_400_000).toISOString()
    let q = hay().order('ts', { ascending: false }).limit(HAY_ROW_CAP)
    if (floor) q = q.gte('ts', floor < rateFloor ? floor : rateFloor)
    const { data, error } = await q
    if (error) return EMPTY
    const rows = ((data ?? []) as EventRow[]).reverse()
    const all = rows.map(toEntry).filter((e): e is HayEntry => e !== null)

    // The balance's lines are the ones the old read returned: nothing from
    // before its own floor, whatever the rates needed.
    const floorMs = floor ? Date.parse(floor) : null
    const balance = floorMs == null ? [...all] : all.filter(e => Date.parse(e.ts) >= floorMs)
    // The anchor itself may sit outside the read — a count logged for a day
    // earlier than its own timestamp, or one that fell to the row cap.
    const anchorEntry = anchor ? toEntry(anchor) : null
    if (anchorEntry && !balance.some(e => e.id === anchorEntry.id)) balance.push(anchorEntry)

    const entries = sinceCount(balance).sort(hayOrder)
    const feeding = recentFeeding(all, nowMs)
    const usual = await getUsual(supabase, [...all, ...(anchorEntry && !all.some(e => e.id === anchorEntry.id) ? [anchorEntry] : [])], rateFloor, nowMs)
    return { entries, feeding, usual, summary: summarizeHay(entries, opts.now, feeding, usual) }
  } catch {
    return EMPTY
  }
}

// ─── Block 66: the usual's own rows ───────────────────────────────────────────
// One small read first; a ranch with no usual stops there and pays nothing
// more. With one: the skips of the look-back and the bunches (gone ones too —
// the day a bunch left is the day its usual ended). RLS-scoped like the rest.
async function getUsual(supabase: SupabaseClient, recorded: HayEntry[], rateFloor: string, nowMs: number): Promise<UsualRead> {
  try {
    const { data: planRows, error } = await effective(supabase
      .from('events')
      .select('id, type, ts, payload')
      .in('type', [USUAL_TYPE, USUAL_OK_TYPE, 'turnout']))
      .order('ts', { ascending: false })
      .limit(500)
    if (error) return NO_USUAL
    const plan = (planRows ?? []) as EventRow[]
    const rows: UsualRow[] = []
    const oks: UsualOk[] = []
    const turnouts: string[] = []
    for (const r of plan) {
      const p = r.payload ?? {}
      if (r.type === USUAL_TYPE) {
        const bales = num(p.bales), from = str(p.from)
        if (bales == null || bales < 0 || !from || !isEvery(p.every)) continue
        rows.push({ id: r.id, lotId: str(p.herd_lot_id), bales, every: p.every, from, setAt: r.ts, headAt: num(p.head_at) })
      } else if (r.type === USUAL_OK_TYPE) {
        const ids = Array.isArray(p.herd_lot_ids) ? p.herd_lot_ids.map(v => str(v)) : []
        const heads: Record<string, number> = {}
        if (p.heads && typeof p.heads === 'object') for (const [k, v] of Object.entries(p.heads as Record<string, unknown>)) if (typeof v === 'number') heads[k] = v
        oks.push({ id: r.id, ts: r.ts, lotIds: ids, heads })
      } else if (r.type === 'turnout') {
        const d = str(p.date); if (d) turnouts.push(d)
      }
    }
    if (rows.length === 0) return NO_USUAL

    const [skipRes, lotRes] = await Promise.all([
      effective(supabase.from('events').select('id, type, ts, payload').eq('type', SKIP_TYPE).eq('payload->>source', 'manual')).gte('ts', rateFloor).limit(HAY_ROW_CAP),
      supabase.from('herd_lots').select('id, name, class, head_count, retired_at, deleted_at, updated_at'),
    ])
    const skips = ((skipRes.data ?? []) as EventRow[]).map(r => ({ lotId: str((r.payload ?? {}).herd_lot_id), ts: r.ts }))
    const lots: UsualLot[] = ((lotRes.data ?? []) as { id: string; name: string | null; class: string; head_count: number | null; retired_at: string | null; deleted_at: string | null; updated_at: string | null }[]).map(l => {
      // Gone: in the trash, retired, or down to zero head (the day the row last changed).
      const gone = l.deleted_at ?? l.retired_at ?? ((l.head_count ?? 0) <= 0 ? l.updated_at : null)
      return { id: l.id, label: lotLabel({ class: l.class as LotClass, name: l.name ?? undefined }), head: l.head_count ?? 0, goneOn: gone ? dayKey(gone) : null }
    })
    return readUsual({ rows, oks, turnouts, lots, recorded, skips }, nowMs)
  } catch {
    return NO_USUAL
  }
}

// ─── Block 58: a count is the hay at that moment ──────────────────────────────
//
// A count used to be a DAY and a feeding an instant, so every feeding on the
// count's day was subtracted from it — including the ones the man had already
// fed before he walked the stack. Fed 1, counted 200, read 199. Most counts
// come after the day's feeding, not before it.
//
// ONE order and ONE comparison, used by the read (sinceCount) and by the
// arithmetic (summarizeHay), so they cannot disagree.

const at = (e: HayEntry) => Date.parse(e.ts)
const madeAt = (e: HayEntry) => (e.made ? Date.parse(e.made) : 0)

/** Which of two lines came first: work time, then the moment it was made on
 *  the phone (073), then id. Never zero for two different lines. */
export function hayOrder(a: HayEntry, b: HayEntry): number {
  return at(a) - at(b) || madeAt(a) - madeAt(b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/** The count that stands as the baseline: the latest day counted for; two for
 *  the same day → the later one by hayOrder. A corrected count carries the
 *  work time of the count it replaced; a voided one is not handed in at all,
 *  so the count before it stands (lib/ledger-effective). */
export function standingCount(entries: HayEntry[]): HayEntry | null {
  let best: HayEntry | null = null
  for (const e of entries) {
    if (e.type !== 'hay_inventory' || !e.as_of) continue
    if (!best || e.as_of > best.as_of! || (e.as_of === best.as_of && hayOrder(e, best) > 0)) best = e
  }
  return best
}

/** A count logged for its own day has a clock time to cut on. One logged for
 *  any other day (back-dated) does not — only the day it names. */
export const countCut = (c: HayEntry): Baseline['cut'] => (c.as_of === dayKey(c.ts) ? 'moment' : 'day')

/** THE comparison: does this line change the balance the count set?
 *  'moment' → only work strictly after the count, by hayOrder.
 *  'day'    → work on or after the ranch day the count names. */
export function afterCount(e: HayEntry, count: HayEntry): boolean {
  if (e.id === count.id) return false
  return countCut(count) === 'moment' ? hayOrder(e, count) > 0 : dayKey(e.ts) >= count.as_of!
}

// The exact cut the read is bounded by — afterCount, the same comparison
// summarizeHay uses for "fed since the count". Counts themselves are never
// trimmed: the baseline is the anchor, and a count logged for a day before its
// own timestamp must survive its own floor. Pure, so the harness can lock it.
export function sinceCount(entries: HayEntry[]): HayEntry[] {
  const count = standingCount(entries)
  if (!count) return entries
  return entries.filter(e => e.type === 'hay_inventory' || afterCount(e, count))
}

/** Block 58b — the feeding the RATES read: every feeding line of the last
 *  RATE_LOOKBACK_DAYS ranch days, oldest first, with no regard to any count.
 *  Hand it the standing lines (the correction chain already applied). Pure. */
export function recentFeeding(entries: HayEntry[], nowMs: number = Date.now()): HayEntry[] {
  const from = dayKey(nowMs - (RATE_LOOKBACK_DAYS - 1) * 86_400_000)
  return entries.filter(e => e.type === 'hay_fed' && dayKey(e.ts) >= from).sort(hayOrder)
}

// Pure: entries (any order) → summary. Exported so the harness can lock it
// without a database. `entries` decide the balance (the count and what came
// after it); `feeding` decides the rate (recentFeeding — before the count or
// after). Left out, the rate reads the feeding in `entries`.
// Block 66: `usual` is lib/hay/usual's read. Its assumed days after the count
// come off the balance beside the recorded feeding, never inside it; with a
// usual in force the run-out is at the usual's own rate. Left out, or with no
// usual on the ranch, every number here is what it was, to the bale.
export function summarizeHay(input: HayEntry[], nowMs: number = Date.now(), feeding?: HayEntry[], usual: UsualRead = NO_USUAL): HaySummary {
  const entries = input.filter(e => !e.assumed).sort(hayOrder)
  if (entries.length === 0) return EMPTY.summary

  const stackedRows = entries.filter(e => e.type === 'bales_stacked')
  const fedRows = entries.filter(e => e.type === 'hay_fed')
  const invRows = entries.filter(e => e.type === 'hay_inventory')

  const sum = (rows: HayEntry[]): Provenanced => ({
    bales: rows.reduce((s, e) => s + e.bales, 0),
    entries: rows.length,
  })

  const stacked = stackedRows.length > 0 ? sum(stackedRows) : null

  let fed: HaySummary['fed'] = null
  if (fedRows.length > 0) {
    const days = new Set(fedRows.map(e => dayKey(e.ts)))
    fed = { ...sum(fedRows), days: days.size, first: fedRows[0].ts, last: fedRows[fedRows.length - 1].ts }
  }

  // Trailing window: the 14 ranch days ending today (inclusive). A rate over
  // the whole window, with the count of days that actually had a line — so
  // "3 bales/day (fed on 2 of 14 days)" reads as what it is. Block 58b: worked
  // from `feeding`, so a count inside the window does not empty it.
  let burnRate: BurnRate | null = null
  let otherRate: { balesPerDay: number; daysWithEntries: number } | null = null
  {
    const to = dayKey(nowMs)
    const from = dayKey(nowMs - (BURN_WINDOW_DAYS - 1) * 86_400_000)
    const inWindow = (feeding ?? fedRows).filter(e => e.type === 'hay_fed').filter(e => { const k = dayKey(e.ts); return k >= from && k <= to })
    if (inWindow.length > 0) {
      const bales = inWindow.reduce((s, e) => s + e.bales, 0)
      // Block 66 (PK, Dec 19): the part of that window nobody's usual speaks for.
      if (usual.live.length > 0) {
        const on = new Set(usual.live.map(u => u.key))
        const other = inWindow.filter(e => !on.has(usualKey(e.herd_lot_id)))
        if (other.length > 0) {
          const b = other.reduce((s, e) => s + e.bales, 0)
          otherRate = { balesPerDay: b / BURN_WINDOW_DAYS, daysWithEntries: new Set(other.map(e => dayKey(e.ts))).size }
        }
      }
      burnRate = {
        balesPerDay: bales / BURN_WINDOW_DAYS,
        windowDays: BURN_WINDOW_DAYS,
        daysWithEntries: new Set(inWindow.map(e => dayKey(e.ts))).size,
        bales,
        entries: inWindow.length,
        from,
        to,
      }
    }
  }

  // Baseline = the count that stands (standingCount).
  const count = standingCount(invRows)
  const baseline: Baseline | null = count
    ? { bales: count.bales, asOf: count.as_of!, loggedAt: count.ts, cut: countCut(count) }
    : null

  // On hand: baseline + stacked since − fed since, where "since" is
  // afterCount — the same comparison the read is cut by. Only ever with a
  // baseline.
  let onHand: OnHand | null = null
  if (baseline && count) {
    const stackedSince = sum(stackedRows.filter(e => afterCount(e, count)))
    const fedSince = sum(fedRows.filter(e => afterCount(e, count)))
    const filled = usual.days.filter(e => afterCount(e, count))
    const byUsual = { bales: filled.reduce((s, e) => s + e.bales, 0), days: new Set(filled.map(e => dayKey(e.ts))).size }
    onHand = {
      bales: baseline.bales + stackedSince.bales - fedSince.bales - byUsual.bales,
      baseline,
      stackedSince,
      fedSince,
      byUsual,
      about: filled.length > 0,
      stalledAsOf: usual.stalledAsOf,
    }
  }

  return {
    stacked,
    fed,
    burnRate,
    range: { from: entries[0].ts, to: entries[entries.length - 1].ts },
    baseline,
    onHand,
    runOut: projectRunOut({ onHand, burnRate, feedDaysLogged: fed?.days ?? 0, usual, otherRate }, nowMs),
  }
}

// Pure, and THE verdict on "how long will it last" at the recent rate — Ranch,
// the receipt after a save, the hay card and the hay page all read this and
// none divides on its own. Gates, in order: a baseline (on hand exists) →
// bales actually left → feeding on at least MIN_WINDOW_FEED_DAYS of the
// trailing window's days → an answer no more than MAX_RUNOUT_DAYS out.
export function projectRunOut(
  input: { onHand: OnHand | null; burnRate: BurnRate | null; feedDaysLogged: number; usual?: UsualRead; otherRate?: { balesPerDay: number; daysWithEntries: number } | null },
  nowMs: number = Date.now(),
): RunOutVerdict {
  const { onHand, burnRate, feedDaysLogged } = input
  if (!onHand) return { withheld: 'no_baseline' }
  if (onHand.bales <= 0) return { withheld: 'nothing_left' }
  // Block 66: with a usual in force the rate is the usual's bales a day — he
  // told us, so the 5-of-14 gate does not apply. MAX_RUNOUT_DAYS still holds.
  // A usual nobody has answered for too long gives no date until someone does.
  const usual = input.usual
  if (usual && usual.live.length > 0) {
    if (usual.stalledAsOf) return { withheld: 'usual_unanswered' }
    // PK, Dec 19 — a mixed ranch: feeding recorded for what no usual covers is added at its own 14-day rate, and
    // the 5-of-14 gate is on that part only. Failing it, the usual's rate stands alone. A recorded feeding that
    // stood in for a usual day is not in `otherRate`, so nothing is counted twice.
    const o = input.otherRate
    const added = o && o.balesPerDay > 0 && o.daysWithEntries >= MIN_WINDOW_FEED_DAYS ? o : null
    const rate = usual.perDay + (added?.balesPerDay ?? 0)
    const daysLeft = Math.floor(onHand.bales / rate)
    if (daysLeft > MAX_RUNOUT_DAYS) return { withheld: 'not_enough_feeding' }
    return {
      date: dayAdd(dayKey(nowMs), daysLeft),
      daysLeft,
      basis: {
        balesPerDay: rate, windowDays: added ? BURN_WINDOW_DAYS : 0, daysWithEntries: added?.daysWithEntries ?? 0, feedDaysLogged, onHandBales: onHand.bales, baselineAsOf: onHand.baseline.asOf, byUsual: true,
        ...(added ? { added: { balesPerDay: added.balesPerDay, usualPerDay: usual.perDay } } : {}),
      },
    }
  }
  if (!burnRate || burnRate.balesPerDay <= 0 || burnRate.daysWithEntries < MIN_WINDOW_FEED_DAYS) return { withheld: 'not_enough_feeding' }
  const daysLeft = Math.floor(onHand.bales / burnRate.balesPerDay)
  if (daysLeft > MAX_RUNOUT_DAYS) return { withheld: 'not_enough_feeding' }
  return {
    // Whole days from the RANCH's own day. Adding 24-hour days to the clock ran a day long for a read late at
    // night whose answer fell past the spring time change.
    date: dayAdd(dayKey(nowMs), daysLeft),
    daysLeft,
    basis: {
      balesPerDay: burnRate.balesPerDay,
      windowDays: burnRate.windowDays,
      daysWithEntries: burnRate.daysWithEntries,
      feedDaysLogged,
      onHandBales: onHand.bales,
      baselineAsOf: onHand.baseline.asOf,
    },
  }
}
