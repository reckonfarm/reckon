import { dayKey } from '@/lib/jobs/format'
import type { HayEntry } from './queries'

// ─── The usual (Block 66) — set the feeding once, record only what changed ────
//
// PK, Dec 16: "the feeding can just be on autopilot, feeding the same every day
// most of the time. It's all about when something changes, that's when you log
// it."
//
// A usual is a PLAN, like the turnout date: an events row of its own type, not
// in MANUAL_EVENT_TYPES, not on the activity record, nobody's name on a day
// nobody recorded. This module turns the plan into ONE day-by-day list of
// assumed feedings and hands that list to the arithmetic that already exists
// (summarizeHay, worstStretch). Nothing else works a usual out.
//
// The rows, and why none of them supersedes another:
//   usual_feeding { herd_lot_id | null, bales, every: 1|2|3, from: 'YYYY-MM-DD' }
//     A change is a NEW row with its own `from`. The row in force on a day is
//     the one with the latest `from` on or before it, so a man who dropped from
//     7 to 5 three weeks ago says so once ("Starting when?") and the days
//     before that keep the 7. bales 0 is "stopped" from that day.
//   usual_ok { herd_lot_ids, heads }   "Still right" — who and when. Never a feeding.
//   feed_skipped { herd_lot_id }       a manual record: that bunch, that day, zero.
//
// For each ranch day and each bunch with a usual in force:
//   a feeding recorded for that bunch that day → the recorded total IS the day
//   recorded as skipped                        → zero
//   nothing recorded                           → the usual
// Only through YESTERDAY, never on the day of a hay count, never past the day
// the bunch was gone or the cattle went to grass, and never more than
// USUAL_STOP_DAYS past the last sign of life.
//
// Pure. scripts/hay-ledger-harness.ts locks every number.

export const USUAL_TYPE = 'usual_feeding'
export const USUAL_OK_TYPE = 'usual_ok'
export const SKIP_TYPE = 'feed_skipped'

/** Days with no sign of life before Today asks "Still feeding…?". Claude's number, PK's to move. */
export const USUAL_ASK_DAYS = 7
/** Days with no sign of life after which the usual stops filling days. Claude's number, PK's to move. */
export const USUAL_STOP_DAYS = 14
/** How far back a usual may fill — the rates' own look-back (RATE_LOOKBACK_DAYS). */
const FILL_LOOKBACK_DAYS = 180

export type Every = 1 | 2 | 3
export const EVERY_WORDS: Record<Every, string> = { 1: 'every day', 2: 'every other day', 3: 'every third day' }
export const isEvery = (v: unknown): v is Every => v === 1 || v === 2 || v === 3

const DAY_MS = 86_400_000
const noon = (key: string) => Date.parse(`${key}T12:00:00Z`)
export const dayAdd = (key: string, n: number) => new Date(noon(key) + n * DAY_MS).toISOString().slice(0, 10)
export const dayDiff = (fromKey: string, toKey: string) => Math.round((noon(toKey) - noon(fromKey)) / DAY_MS)
/** The key a usual is held under: the bunch, or '' for a usual with no bunch. */
export const usualKey = (lotId: string | null | undefined) => lotId ?? ''

export interface UsualRow {
  id: string
  lotId: string | null
  /** 0 = stopped from `from`. */
  bales: number
  every: Every
  /** 'YYYY-MM-DD' — the first ranch day this amount is the usual. */
  from: string
  /** ISO — when it was set. */
  setAt: string
  /** The bunch's head when it was set, so a later change of head can be asked about once. */
  headAt: number | null
}

export interface UsualOk {
  id: string
  ts: string
  lotIds: (string | null)[]
  /** Head of each bunch when "Still right" was tapped, by bunch id. */
  heads: Record<string, number>
}

export interface UsualLot {
  id: string
  label: string
  head: number
  /** 'YYYY-MM-DD' the bunch was gone (deleted, retired, or at zero head). Null while it is on the ranch. */
  goneOn: string | null
}

export interface UsualInput {
  rows: UsualRow[]
  oks: UsualOk[]
  /** Every turnout date that stands, 'YYYY-MM-DD'. */
  turnouts: string[]
  lots: UsualLot[]
  /** Standing feedings and counts (the ledger's own lines, any order). */
  recorded: HayEntry[]
  /** Standing skips. */
  skips: { lotId: string | null; ts: string }[]
}

export interface LiveUsual {
  key: string
  lotId: string | null
  /** The bunch's name, or null for a usual with no bunch. */
  label: string | null
  bales: number
  every: Every
  from: string
  perDay: number
  /** The newest day it was known good: set or changed, "Still right", a feeding or a skip for the bunch, a hay count. */
  lastSign: string
  quietDays: number
  /** More than USUAL_ASK_DAYS quiet: Today asks. */
  ask: boolean
  /** More than USUAL_STOP_DAYS quiet: it has stopped filling days. */
  stalled: boolean
  /** The last day it may fill while quiet (lastSign + USUAL_STOP_DAYS). */
  fillsThrough: string
  /** Set when the bunch's head is not what it was when the usual was last set or answered. */
  headChange: { from: number; to: number } | null
}

export interface UsualRead {
  /** The assumed feedings — one per bunch per filled day, flagged, oldest first. */
  days: HayEntry[]
  /** The usuals in force today. */
  live: LiveUsual[]
  /** Bales a day across every usual in force. 0 with none. */
  perDay: number
  /** The day the hay number stopped moving, when a usual has gone unanswered too long. */
  stalledAsOf: string | null
}

export const NO_USUAL: UsualRead = { days: [], live: [], perDay: 0, stalledAsOf: null }

/** The assumed feeding for one bunch on one day, in the ledger's own shape. */
function assumed(key: string, lotId: string | null, day: string, bales: number): HayEntry {
  // Noon on the ranch: after any count of an earlier day, inside its own ranch day in either half of the year.
  return { id: `usual:${key}:${day}`, type: 'hay_fed', ts: `${day}T19:00:00Z`, bales, place_id: null, herd_lot_id: lotId, as_of: null, made: null, assumed: true }
}

export function readUsual(input: UsualInput, nowMs: number = Date.now()): UsualRead {
  if (input.rows.length === 0) return NO_USUAL
  const today = dayKey(nowMs)
  const yesterday = dayAdd(today, -1)
  const floor = dayAdd(today, -(FILL_LOOKBACK_DAYS - 1))
  const lots = new Map(input.lots.map(l => [l.id, l]))
  const turnouts = [...input.turnouts].sort()

  const countDays = new Set<string>()
  const fedOn = new Set<string>()       // `${key}|${day}` — a feeding recorded for that bunch that day
  const signs = new Map<string, string>()   // key → newest sign day
  let lastCount: string | null = null
  const sign = (key: string, day: string) => { if (day <= today && day > (signs.get(key) ?? '')) signs.set(key, day) }

  for (const e of input.recorded) {
    if (e.assumed) continue
    if (e.type === 'hay_inventory') {
      if (e.as_of) countDays.add(e.as_of)
      const d = dayKey(e.ts)
      if (d <= today && (!lastCount || d > lastCount)) lastCount = d
    } else if (e.type === 'hay_fed') {
      const k = usualKey(e.herd_lot_id), d = dayKey(e.ts)
      fedOn.add(`${k}|${d}`); sign(k, d)
    }
  }
  for (const s of input.skips) { const k = usualKey(s.lotId), d = dayKey(s.ts); fedOn.add(`${k}|${d}`); sign(k, d) }
  for (const o of input.oks) for (const id of o.lotIds) sign(usualKey(id), dayKey(o.ts))

  const byKey = new Map<string, UsualRow[]>()
  for (const r of input.rows) {
    const k = usualKey(r.lotId)
    sign(k, dayKey(r.setAt))
    const list = byKey.get(k); if (list) list.push(r); else byKey.set(k, [r])
  }

  const days: HayEntry[] = []
  const live: LiveUsual[] = []

  for (const [key, rows] of byKey) {
    // In force on a day: the latest `from` on or before it; two for one day → the one set last.
    rows.sort((a, b) => a.from.localeCompare(b.from) || a.setAt.localeCompare(b.setAt) || (a.id < b.id ? -1 : 1))
    const lotId = rows[0].lotId
    const lot = lotId ? lots.get(lotId) ?? null : null
    // A bunch the ranch no longer has at all (not even retired) is gone from the start.
    const goneOn = lotId ? (lot ? lot.goneOn : '0000-00-00') : null
    const rowOn = (day: string): UsualRow | null => { let r: UsualRow | null = null; for (const x of rows) { if (x.from <= day) r = x; else break } return r }
    const inForce = (day: string): UsualRow | null => {
      const r = rowOn(day)
      if (!r || r.bales <= 0) return null
      if (goneOn && goneOn <= day) return null
      // It ends on the turnout date: any turnout after the day it started, on or before this day.
      if (turnouts.some(t => t > r.from && t <= day)) return null
      return r
    }

    const counted = lastCount
    if (counted) sign(key, counted)
    const lastSign = signs.get(key) ?? rows[rows.length - 1].from
    const fillsThrough = dayAdd(lastSign, USUAL_STOP_DAYS)
    const through = fillsThrough < yesterday ? fillsThrough : yesterday
    const start = rows[0].from > floor ? rows[0].from : floor

    for (let d = start; d <= through; d = dayAdd(d, 1)) {
      const r = inForce(d)
      if (!r) continue
      if (dayDiff(r.from, d) % r.every !== 0) continue
      if (countDays.has(d)) continue          // a count is usually made after feeding
      if (fedOn.has(`${key}|${d}`)) continue  // recorded, or skipped: that IS the day
      days.push(assumed(key, lotId, d, r.bales))
    }

    const now = inForce(today)
    if (now) {
      const quietDays = dayDiff(lastSign, today)
      // The head it was last set or answered at: the newest row or "Still right" that carries one.
      let headAt: number | null = null, headWhen = ''
      for (const r of rows) if (r.headAt != null && r.setAt >= headWhen) { headAt = r.headAt; headWhen = r.setAt }
      if (lotId) for (const o of input.oks) if (o.lotIds.includes(lotId) && typeof o.heads[lotId] === 'number' && o.ts >= headWhen) { headAt = o.heads[lotId]; headWhen = o.ts }
      live.push({
        key, lotId, label: lot?.label ?? null,
        bales: now.bales, every: now.every, from: now.from, perDay: now.bales / now.every,
        lastSign, quietDays,
        ask: quietDays > USUAL_ASK_DAYS,
        stalled: quietDays > USUAL_STOP_DAYS,
        fillsThrough,
        headChange: lot && headAt != null && lot.head !== headAt ? { from: headAt, to: lot.head } : null,
      })
    }
  }

  days.sort((a, b) => a.ts.localeCompare(b.ts) || (a.id < b.id ? -1 : 1))
  live.sort((a, b) => b.perDay - a.perDay || a.key.localeCompare(b.key))
  const stalled = live.filter(u => u.stalled)
  return {
    days,
    live,
    perDay: live.reduce((n, u) => n + u.perDay, 0),
    stalledAsOf: stalled.length ? stalled.reduce((d, u) => (u.fillsThrough < d ? u.fillsThrough : d), stalled[0].fillsThrough) : null,
  }
}

// ─── The words — one place, so Today, the hay page and the checks read the same ─

const shortDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const balesWord = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'bale' : 'bales'}`

/** "7 bales · Heavy cows" — the row's first line. */
export const usualTitle = (u: Pick<LiveUsual, 'bales' | 'label'>) => `${balesWord(u.bales)}${u.label ? ` · ${u.label}` : ''}`
/** "The usual" · "The usual, every other day". */
export const usualWords = (u: Pick<LiveUsual, 'every'>) => (u.every === 1 ? 'The usual' : `The usual, ${EVERY_WORDS[u.every]}`)

/** "Still feeding 7 to Heavy cows?" — one usual by name; several are one line for the whole ranch. */
export function stillFeedingLine(usuals: Pick<LiveUsual, 'bales' | 'label'>[]): string {
  if (usuals.length === 1) {
    const u = usuals[0]
    return u.label ? `Still feeding ${u.bales.toLocaleString('en-US')} to ${u.label}?` : `Still feeding ${balesWord(u.bales)}?`
  }
  return `Still feeding the usual to ${usuals.length} bunches?`
}

/** "602 on Dec 30. Still feeding 7 to Heavy cows?" — the hay number when a usual has gone unanswered. */
export const stalledLine = (onHand: number, asOf: string, usuals: Pick<LiveUsual, 'bales' | 'label'>[]) =>
  `${onHand.toLocaleString('en-US')} on ${shortDay(asOf)}. ${stillFeedingLine(usuals)}`

/** "Heavy cows went from 300 to 220 head. Still 7 bales?" */
export const headChangeLine = (u: Pick<LiveUsual, 'bales' | 'label'> & { headChange: { from: number; to: number } }) =>
  `${u.label ?? 'The bunch'} went from ${u.headChange.from.toLocaleString('en-US')} to ${u.headChange.to.toLocaleString('en-US')} head. Still ${balesWord(u.bales)}?`

/** What Today asks, at most one line: a changed head first (it names its bunch), else the quiet usuals. Null = nothing to ask. */
export function usualAsk(read: UsualRead, onHand: number | null): { kind: 'head' | 'stalled' | 'quiet'; line: string; usuals: LiveUsual[] } | null {
  const head = read.live.find(u => u.headChange && u.headChange.to > 0)
  if (head) return { kind: 'head', line: headChangeLine(head as LiveUsual & { headChange: { from: number; to: number } }), usuals: [head] }
  const stalled = read.live.filter(u => u.stalled)
  if (stalled.length && read.stalledAsOf) return { kind: 'stalled', line: onHand != null ? stalledLine(onHand, read.stalledAsOf, stalled) : stillFeedingLine(stalled), usuals: stalled }
  const quiet = read.live.filter(u => u.ask)
  if (quiet.length) return { kind: 'quiet', line: stillFeedingLine(quiet), usuals: quiet }
  return null
}
