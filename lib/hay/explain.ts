import { dayKey, fmtDay, fmtTime, plural, ranchYearStart } from '../jobs/format'
import { NOT_ENOUGH_FEEDING, RATE_LOOKBACK_DAYS, type Baseline, type HayEntry, type HaySummary, type OnHand, type RunOutVerdict } from './queries'
import type { HayNumber } from '../ranch-view'

// ─── One explanation of hay on hand (Block 6 · 6C) ────────────────────────────
// The receipt after a feeding and the Hay panel state the SAME complete
// equation, from the same numbers: what was counted, what was added since,
// what was fed since, what is on hand. The Sept 8 audit's receipt read "323
// remaining from your count of 420 … 102 fed since" and left out the 5
// stacked; a man who checks 420 − 102 gets 318 and stops trusting the app's
// arithmetic. Every term is shown, zero included, so the subtraction on the
// back of an envelope comes out the same.
// Scope is the ranch: the ledger behind on hand is ranch-wide (every stack,
// every place), and it is never a particular stack's balance — the line says
// so, and the count's date is the equation's effective date.

export interface OnHandExplanation {
  equation: string          // "200 counted Tue, Sep 8, 2026 + 5 added − 12 fed = 193 bales on hand"
  /** Block 11 (11.12): the ANSWER on its own — "193 bales on hand". The
   *  equation is how it was reached and belongs one tap away; this is the
   *  number a man wants off a receipt at the feed ground. */
  balance: string
  scope: string             // "across the ranch since that count — not any one stack's balance"
  shortfall: string | null  // when on hand reads below zero: more fed than the count allows
}

export const ranchDay = (key: string) => fmtDay(`${key}T12:00:00-06:00`)

// Block 58 — WHEN the count stands from, as the equation says it. A count
// logged for its own day is the hay at that moment, so the line carries the
// clock time: it is why a feeding from earlier that day is not in "fed". A
// count logged for another day has no clock time, only the day it names, and
// everything fed that day counts as since it.
export const countedWhen = (b: Baseline) =>
  b.cut === 'moment' ? `${ranchDay(b.asOf)}, ${fmtTime(b.loggedAt)}` : ranchDay(b.asOf)

/** The one line shown where a date or a days-left would be, when there is none
 *  to give. Null when there is an answer, or no count to answer from. */
export function howLongWithheld(r: RunOutVerdict): string | null {
  if (r.date) return null
  return r.withheld === 'not_enough_feeding' ? NOT_ENOUGH_FEEDING : r.withheld === 'nothing_left' ? 'The stack is at zero.' : null
}

const rate1 = (r: number) => (r >= 10 ? r.toFixed(0) : r.toFixed(1))
/**
 * Block 66 (PK, Dec 19): what a run-out at the usual used, in plain words, for every screen that says it.
 * `alone` — the usual's rate stood alone ("at the usual"); otherwise `words` names both parts.
 */
export function usualRateWords(b: { balesPerDay: number; windowDays: number; daysWithEntries: number; added?: { balesPerDay: number; usualPerDay: number } }): { alone: boolean; words: string } {
  if (!b.added) return { alone: true, words: 'the usual' }
  return { alone: false, words: `the usual ${rate1(b.added.usualPerDay)} plus ${rate1(b.added.balesPerDay)} recorded for other feeding (fed on ${b.daysWithEntries} of the last ${b.windowDays} days)` }
}

/** Block 66 (ruling 2c): "about 670" when any assumed day is in the number; "670" with none. THE way a hay-on-hand number is written, on every screen. */
export const aboutBales = (o: Pick<OnHand, 'bales' | 'about'>) => `${o.about ? 'about ' : ''}${o.bales.toLocaleString('en-US')}`

const monthDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/**
 * Block 66 (ruling 2): where the number came from, in one line, when the usual
 * is in it — "700 counted Dec 16 − 21 by the usual − 9 recorded = about 670".
 * Bales added since the count are named only when there are some.
 */
export function usualEquation(o: OnHand): string {
  const n = (v: number) => v.toLocaleString('en-US')
  return `${n(o.baseline.bales)} counted ${monthDay(o.baseline.asOf)}${o.stackedSince.bales > 0 ? ` + ${n(o.stackedSince.bales)} added` : ''} − ${n(o.byUsual.bales)} by the usual − ${n(o.fedSince.bales)} recorded = ${aboutBales(o)}`
}

export function explainOnHand(o: OnHand): OnHandExplanation {
  const b = o.baseline
  // Block 66: with assumed days in the number the equation is the usual's line, and the balance says "about".
  const equation = o.about
    ? usualEquation(o)
    : `${b.bales.toLocaleString()} counted ${countedWhen(b)} + ${o.stackedSince.bales.toLocaleString()} added − ${o.fedSince.bales.toLocaleString()} fed = ${plural(o.bales, 'bale')} on hand`
  return {
    equation,
    balance: o.about ? `${aboutBales(o)} ${o.bales === 1 ? 'bale' : 'bales'} on hand` : `${plural(o.bales, 'bale')} on hand`,
    scope: 'across the ranch since that count — not any one stack’s balance',
    shortfall: o.bales < 0 ? `more fed than your ${ranchDay(b.asOf)} count allows; recount when you can` : null,
  }
}

/**
 * Block 65 — "Feed used this season" reads this season: every standing feeding
 * since the ranch year began, before a count or after it, off the ledger's
 * `feeding` list. That list reaches back RATE_LOOKBACK_DAYS; when the ranch
 * year began before it does, `since` is the first day the list can speak for
 * and the line says "since" that day — never a short number called a season.
 * A count is not a feeding and never moves this. Pure.
 */
export function seasonFeed(feeding: HayEntry[], nowMs: number = Date.now()): NonNullable<HayNumber['fedThisSeason']> | null {
  const yearStart = dayKey(ranchYearStart(nowMs))
  const reach = dayKey(nowMs - (RATE_LOOKBACK_DAYS - 1) * 86_400_000)
  const from = yearStart > reach ? yearStart : reach
  const fed = feeding.filter(e => e.type === 'hay_fed' && dayKey(e.ts) >= from)
  if (fed.length === 0) return null
  return {
    bales: fed.reduce((n, e) => n + e.bales, 0),
    entries: fed.length,
    days: new Set(fed.map(e => dayKey(e.ts))).size,
    since: yearStart < reach ? reach : null,
  }
}

/** The hay number off a summary — the Ranch view's and the example ranch's, so both read one verdict. `feeding` is the ledger's (Block 58b). */
export function hayNumber(s: HaySummary, feeding: HayEntry[] = [], nowMs: number = Date.now()): HayNumber | null {
  if (!s.onHand) return null
  const r = s.runOut
  return {
    onHand: s.onHand.bales,
    baselineAsOf: s.onHand.baseline.asOf,
    countedWhen: countedWhen(s.onHand.baseline),
    countedBales: s.onHand.baseline.bales,
    stackedSince: s.onHand.stackedSince.bales,
    fedSince: s.onHand.fedSince.bales,
    byUsual: s.onHand.byUsual.bales,
    about: s.onHand.about,
    stalledAsOf: s.onHand.stalledAsOf,
    usualPerDay: r.date && r.basis.byUsual ? r.basis.balesPerDay : null,
    usualRate: r.date && r.basis.byUsual ? usualRateWords(r.basis).words : null,
    daysLeft: r.date ? r.daysLeft : null,
    // Block 66: a usual nobody has answered — the number stopped on a day, and the line says which and what catches it up.
    withheld: s.onHand.stalledAsOf ? `As of ${monthDay(s.onHand.stalledAsOf)}. Tap Still right on Today and this catches up.` : howLongWithheld(r),
    rate: r.date && !r.basis.byUsual ? { balesPerDay: r.basis.balesPerDay, windowDays: r.basis.windowDays, daysWithEntries: r.basis.daysWithEntries, bales: s.burnRate?.bales ?? 0 } : null,
    fedThisSeason: seasonFeed(feeding, nowMs),
  }
}
