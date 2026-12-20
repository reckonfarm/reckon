import { dayKey, todayKey } from '@/lib/jobs/format'
import { MIN_FEED_DAYS, hayOrder, type HayEntry, type OnHand } from './queries'
import type { UsualRead } from './usual'

// ─── Will the hay reach grass? (Block 9) ──────────────────────────────────────
//
// The hay ledger already answers "how long at the rate I have been feeding".
// That is a runway with no runway's end. This adds the target — the day the
// cattle go back to grass — and answers the only question that changes what a
// man does in November: do I have enough, and if not, how short am I.
//
// PK's rulings, and where each one lives:
//
//  * WORST CASE IS TWO DATES, NOT A WORST RATE. "Two dates is a question I can
//    act on; a worst rate is a number I'd argue with." So the answer is a
//    pair: turnout as he expects it, and turnout LATE_DAYS late. One rate,
//    two targets.
//
//  * THE RATE COMES FROM HIS OWN LEDGER — his worst sustained fourteen days
//    of recorded feeding (the last RATE_LOOKBACK_DAYS, on either side of a
//    count — Block 58b), not climatology and not a new data source. Planning at the
//    trailing average is planning for an average winter, which is not what the
//    hay has to survive.
//
//  * IF THERE IS NOT ENOUGH WINTER YET, SAY SO PLAINLY INSTEAD OF SUBSTITUTING
//    SOMETHING. A ledger that does not yet span fourteen days has no worst
//    fourteen days in it. The rate is then measured over what there is and
//    reports `full: false`, and the surface must never call that a worst case.
//
//  * THE ANSWER APPEARS BEFORE THE RUN-OUT DATE'S GATE DOES. The run-out
//    projection in lib/hay/queries stays behind MIN_FEED_DAYS, because a date
//    is a claim. This is a comparison, and it is useful the first week — "5
//    days of feeding so far — this will sharpen" beats a blank screen in
//    November when the decision is whether to buy hay. `thin` says which.
//
// OPEN GAP, deliberately not built (PK, Block 9): EVERY NUMBER HERE IS BALES,
// NEVER TONS. The ledger counts bales and nothing anywhere records what one
// weighs, so "1,422 short" cannot become "$X to cover" — and the next question
// after a shortfall is always what it costs. Closing it is real work, not a
// constant: bale weight varies by cutting, by crop and by baler, so it belongs
// to the bale itself or to the stack, not to the ranch. Get the bales right
// first. Nothing in this module may quietly imply a weight in the meantime.
//
// Pure, so scripts/hay-ledger-harness.ts locks every number without a database.

/** The window a "sustained" rate is measured over. Matches BURN_WINDOW_DAYS. */
export const WORST_WINDOW_DAYS = 14

/** How late the second date is. Three weeks, PK's number. */
export const LATE_DAYS = 21

const DAY_MS = 86_400_000

/** Whole ranch days from one 'YYYY-MM-DD' key to another. */
export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T12:00:00Z`) - Date.parse(`${fromKey}T12:00:00Z`)) / DAY_MS)
}

/** 'YYYY-MM-DD' n days after a key. */
export function addDays(key: string, n: number): string {
  return dayKey(Date.parse(`${key}T12:00:00Z`) + n * DAY_MS)
}

export interface Stretch {
  balesPerDay: number
  bales: number      // fed inside the measured window
  from: string       // ranch-day keys bounding it
  to: string
  days: number       // the span the rate was divided by
  /** True when a complete WORST_WINDOW_DAYS window was available to measure. */
  full: boolean
}

/**
 * The heaviest sustained feeding he has recorded: the WORST_WINDOW_DAYS window
 * with the most bales in it, anywhere between the first feeding handed in and
 * today. Quiet days inside a window count as zero — that is what "sustained"
 * means, and it is why the answer is not simply the busiest day.
 *
 * Block 58b: it is handed the ledger's `feeding` (the last RATE_LOOKBACK_DAYS,
 * before the count or after it), so a heavy fortnight that ended before he
 * recounted is still the one he plans at. A count is not a feeding and is not
 * read here.
 *
 * When the feeding does not yet span a full window there is no worst fourteen
 * days to find, so the rate is measured over everything there is and `full`
 * is false. The caller must say so rather than dress it up.
 */
export function worstStretch(feeding: HayEntry[], nowMs: number = Date.now()): Stretch | null {
  const fed = feeding.filter(e => e.type === 'hay_fed')
  if (fed.length === 0) return null

  const perDay = new Map<string, number>()
  for (const e of fed) perDay.set(dayKey(e.ts), (perDay.get(dayKey(e.ts)) ?? 0) + e.bales)

  const today = todayKey(nowMs)
  // The domain starts at the first FEEDING, never at a count (58b): a count
  // this morning does not start the winter over.
  const first = fed.reduce((a, e) => (dayKey(e.ts) < a ? dayKey(e.ts) : a), today)
  const span = daysBetween(first, today) + 1

  const sum = (fromKey: string, toKey: string) => {
    let n = 0
    for (const [k, v] of perDay) if (k >= fromKey && k <= toKey) n += v
    return n
  }

  if (span < WORST_WINDOW_DAYS) {
    const bales = sum(first, today)
    return { balesPerDay: bales / span, bales, from: first, to: today, days: span, full: false }
  }

  let best: Stretch | null = null
  for (let end = WORST_WINDOW_DAYS - 1; end < span; end++) {
    const to = addDays(first, end)
    const from = addDays(to, -(WORST_WINDOW_DAYS - 1))
    const bales = sum(from, to)
    if (!best || bales > best.bales) {
      best = { balesPerDay: bales / WORST_WINDOW_DAYS, bales, from, to, days: WORST_WINDOW_DAYS, full: true }
    }
  }
  return best
}

export interface Scenario {
  /** 'YYYY-MM-DD' the cattle go to grass in this scenario. */
  date: string
  /** Whole ranch days from today to that date. */
  days: number
  /** Bales the rate says it takes to get there — the DISPLAYED figure. */
  needed: number
  /** True when what is on hand covers `needed`. */
  reaches: boolean
  /** needed − on hand, when short. Zero otherwise. */
  short: number
  /** on hand − needed, when it reaches. Zero otherwise. */
  spare: number
  /** The ranch day the stack hits zero at this rate. Only when short. */
  runShort: string | null
}

// Every figure the surface prints is the one the arithmetic used, so a man who
// checks it on the back of an envelope gets the same answer (the 6C rule).
function scenario(turnout: string, today: string, onHand: number, rate: number): Scenario {
  const days = daysBetween(today, turnout)
  const needed = Math.round(rate * days)
  const reaches = onHand >= needed
  return {
    date: turnout,
    days,
    needed,
    reaches,
    short: reaches ? 0 : needed - onHand,
    spare: reaches ? onHand - needed : 0,
    runShort: reaches ? null : addDays(today, Math.floor(onHand / rate)),
  }
}

export type PlanWithheld =
  /** No turnout date set — the one thing only he can answer. */
  | 'no_turnout'
  /** The turnout he set has come and gone. */
  | 'turnout_past'
  /** No counted baseline, so there is no on-hand to compare against. */
  | 'no_baseline'
  /** Nothing fed yet, so there is no rate of his own to plan at. */
  | 'no_feeding'

export interface HayPlan {
  turnout: string
  onHand: number
  /** Block 66: a day the usual filled is in `onHand` — the surface says "about". */
  about?: true
  rate: Stretch
  expected: Scenario
  late: Scenario
  /** Distinct feeding days behind the rate. */
  feedDays: number
  /** Under MIN_FEED_DAYS — the answer still shows, and says this. */
  thin: boolean
  /** Block 66: the list (recorded and by the usual) is shorter than a full window, so the plan is at the usual's own rate. */
  atUsual?: true
  withheld?: undefined
}

/**
 * The pair. One rate, two targets, both answered as bales needed against bales
 * on hand — and, when short, the day the stack runs out.
 */
export function planToTurnout(
  input: { turnout: string | null; onHand: OnHand | null; feeding: HayEntry[]; /** Block 66: the ledger's `usual`. Left out, the plan is what it was. */ usual?: UsualRead },
  nowMs: number = Date.now(),
): HayPlan | { withheld: PlanWithheld } {
  const { turnout, onHand, usual } = input
  if (!turnout) return { withheld: 'no_turnout' }
  const today = todayKey(nowMs)
  if (daysBetween(today, turnout) <= 0) return { withheld: 'turnout_past' }
  if (!onHand) return { withheld: 'no_baseline' }
  // Block 66: the same day-by-day list the balance reads — recorded feeding and
  // the days the usual filled. With no usual it is `feeding`, line for line.
  const feeding = usual && usual.days.length > 0 ? [...input.feeding, ...usual.days].sort(hayOrder) : input.feeding
  const inForce = !!usual && usual.live.length > 0 && usual.perDay > 0
  let rate = worstStretch(feeding, nowMs)
  let atUsual = false
  // Shorter than fourteen days: plan at the usual, and say so.
  if (inForce && (!rate || !rate.full)) {
    rate = { balesPerDay: usual!.perDay, bales: rate?.bales ?? 0, from: rate?.from ?? today, to: today, days: rate?.days ?? 0, full: false }
    atUsual = true
  }
  if (!rate || rate.balesPerDay <= 0) return { withheld: 'no_feeding' }

  const feedDays = new Set(feeding.filter(e => e.type === 'hay_fed').map(e => dayKey(e.ts))).size
  return {
    turnout,
    onHand: onHand.bales,
    rate,
    expected: scenario(turnout, today, onHand.bales, rate.balesPerDay),
    late: scenario(addDays(turnout, LATE_DAYS), today, onHand.bales, rate.balesPerDay),
    feedDays,
    thin: !inForce && feedDays < MIN_FEED_DAYS,
    ...(onHand.about ? { about: true as const } : {}),
    ...(atUsual ? { atUsual: true as const } : {}),
  }
}
