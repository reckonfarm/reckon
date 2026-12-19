import { getGrazingPeriods } from './grazing-periods'
import { resolveDefaultGrazingWindow } from './grazing-window'
import type { GrazingPeriod } from './lfp-eligibility'
import { lfpYears } from './lfp-year'
import { todayISO } from './programDates'

// ─── The Thursday email's grazing window (Block 74, ruling 5) ────────────────
//
// The email used to work its own year (October to September). From March 2 to
// September 30 that was LAST year's window, weeks after FSA stopped taking
// applications for it, while every screen had moved on to this year. It asks
// lfpYears() now, like everything else: the loss year that leads today.
//
// What stays the email's own: the window is the BROADEST across the county's
// forage types (earliest start, latest end) — if any forage type meets the
// rule the alert is worth sending — and it ends today while the period is
// still running. A county with no FSA period on file gets the same generic
// season the screens give it (lib/grazing-window.ts); the made-up Oct 1 –
// Sep 30 window is gone (no watched county was on it the day it was removed,
// Dec 19, 2026).
//
// `started` false = the lead year's window has not opened: nothing is measured
// yet, so there is nothing to alert on. Pure: hand it a day, get the same answer.

export function alertGrazingWindow(fips: string, today: string = todayISO()): { gp: GrazingPeriod; lossYear: number; started: boolean } {
  const lossYear = lfpYears(today).lead.lossYear
  const periods = Object.values(getGrazingPeriods(fips) ?? {})
  let start: string, end: string
  if (periods.length > 0) {
    start = periods.map(e => `${lossYear}-${e.start}`).sort()[0]
    end = periods.map(e => {
      // An end month before its start month crosses into the next year.
      const wraps = parseInt(e.end.slice(0, 2), 10) < parseInt(e.start.slice(0, 2), 10)
      return `${wraps ? lossYear + 1 : lossYear}-${e.end}`
    }).sort().reverse()[0]
  } else {
    const generic = resolveDefaultGrazingWindow(fips, undefined, lossYear)
    start = generic.startDate
    end = generic.endDate
  }
  return { gp: { startDate: start, endDate: end < today ? end : today }, lossYear, started: start <= today }
}
