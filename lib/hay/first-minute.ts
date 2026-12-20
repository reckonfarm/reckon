import { RANCH_TZ, fmtDay } from '../jobs/format'
import { summarizeHay, type HayEntry } from './queries'
import { planToTurnout } from './plan'
import { readUsual, type UsualRow } from './usual'

// ─── The first minute (Block 67) — how long will your hay last? ───────────────
//
// Two numbers and no account. This module does NO arithmetic of its own: it
// builds exactly what "Save this to my ranch" will put on a new ranch — one
// hay count dated today and one usual with no bunch starting today — and hands
// them to the functions the hay page already reads (readUsual → summarizeHay →
// planToTurnout). So the date a man sees signed out is the date his hay page
// shows after he saves, by construction and not by a second copy.
//
// "Today" is the PHONE's own calendar day (PK's order). lib/hay works in ranch
// days from an instant, so it is handed noon on the ranch on that day.
//
// Pure. scripts/hay-ledger-harness.ts locks every line.

export interface FirstMinuteInput {
  /** Bales on hand. */
  onHand: number | null
  /** Bales fed a day. */
  perDay: number | null
  /** 'YYYY-MM-DD', or null. Today or earlier is ignored. */
  turnout: string | null
}

export interface FirstMinute {
  /** "Runs out around Sat, Mar 27, 2027." — or the more-than-a-year line. */
  line: string
  /** 'YYYY-MM-DD' the stack reaches zero; null past MAX_RUNOUT_DAYS. */
  date: string | null
  /** The turnout line, when a turnout day still ahead was given. */
  turnoutLine: string | null
  /** The arithmetic behind the turnout line, for a check to show. */
  turnout: { date: string; days: number; needed: number; short: number; spare: number } | null
  /** "At 7 bales a day, every day. Change a number and it changes." */
  quiet: string
}

export const MORE_THAN_A_YEAR = 'More than a year of hay at that rate.'

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/
const whole = (n: number | null): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1
const balesWord = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'bale' : 'bales'}`
const longDay = (key: string) => fmtDay(`${key}T12:00:00-06:00`)
const monthDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { timeZone: RANCH_TZ, month: 'short', day: 'numeric' })

/** The phone's own calendar day, 'YYYY-MM-DD'. */
export function phoneDay(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Noon on the ranch on a calendar day: the instant lib/hay reads as that day, in either half of the year. */
export const noonOn = (day: string) => Date.parse(`${day}T19:00:00Z`)

/** Null = no answer line at all: a blank, a zero, or anything that is not a whole number of bales. */
export function firstMinute(input: FirstMinuteInput, today: string): FirstMinute | null {
  const { onHand, perDay } = input
  if (!whole(onHand) || !whole(perDay) || !DAY_RE.test(today)) return null
  const now = noonOn(today)
  const ts = new Date(now).toISOString()
  const turnoutDay = input.turnout && DAY_RE.test(input.turnout) && input.turnout > today ? input.turnout : null

  const count: HayEntry = { id: 'first-minute-count', type: 'hay_inventory', ts, bales: onHand, place_id: null, herd_lot_id: null, as_of: today }
  const row: UsualRow = { id: 'first-minute-usual', lotId: null, bales: perDay, every: 1, from: today, setAt: ts, headAt: null }
  const usual = readUsual({ rows: [row], oks: [], turnouts: turnoutDay ? [turnoutDay] : [], lots: [], recorded: [count], skips: [] }, now)
  const summary = summarizeHay([count], now, [], usual)
  const runOut = summary.runOut
  // With a count and a usual in force the only verdict without a date is "too far out to say".
  if (!runOut.date && runOut.withheld !== 'not_enough_feeding') return null

  let turnout: FirstMinute['turnout'] = null
  let turnoutLine: string | null = null
  const plan = planToTurnout({ turnout: turnoutDay, onHand: summary.onHand, feeding: [], usual }, now)
  if (!plan.withheld) {
    const e = plan.expected
    turnout = { date: e.date, days: e.days, needed: e.needed, short: e.short, spare: e.spare }
    const on = monthDay(e.date)
    // Within one day's feeding either way is "nothing to spare".
    turnoutLine = Math.abs(onHand - e.needed) <= plan.rate.balesPerDay
      ? `That gets you to turnout on ${on}, with nothing to spare.`
      : e.reaches
        ? `About ${balesWord(e.spare)} to spare at turnout on ${on}.`
        : `About ${balesWord(e.short)} short of turnout on ${on}.`
  }

  return {
    line: runOut.date ? `Runs out around ${longDay(runOut.date)}.` : MORE_THAN_A_YEAR,
    date: runOut.date ?? null,
    turnoutLine,
    turnout,
    quiet: `At ${balesWord(perDay)} a day, every day. Change a number and it changes.`,
  }
}
