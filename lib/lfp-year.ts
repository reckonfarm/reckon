import { deadlineFor, fmtDeadlineLong, todayISO, type ProgramDate } from './programDates'

// ─── Which LFP loss year a screen is about — THE one place (Block 61) ─────────
//
// LFP runs on the calendar year the grazing loss happened in, and FSA takes
// applications for that year until about March 1 of the next. So the year a
// rancher needs first is NOT the calendar year: on Jan 2, 2027 he still has
// until March 1 to apply for 2026, and 2027 has barely begun.
//
// Every screen, share card and weekly capture asks lfpYears(). Nothing else
// reads a year off the clock. Pure: hand it a day, get the same answer.
//
//   through the due date of last year's losses  → last year LEADS, this year is 'new'
//   after it                                    → this year LEADS, last year is 'closed'
//
// The due date PRINTED is only ever a verified row in lib/programDates.ts.
// With no row for last year, FSA's standing rule (March 1 of the next year)
// still decides which year leads, so a missing row can never drop a year that
// is still open — but no date is printed for it. A screen then says to ask the
// FSA office, as before.
//
// A grazing window belongs to the loss year it OPENS in (lib/grazing-window.ts),
// which is also how the weekly snapshots are keyed (program_year).

export interface LfpLossYear {
  /** The calendar year the grazing loss happened in. */
  lossYear: number
  /** 'lead' is shown first · 'new' is the year just begun while last year is still open · 'closed' is past its due date. */
  role: 'lead' | 'new' | 'closed'
  /** Can a rancher still apply for this year's losses? */
  open: boolean
  /** The verified due date, or null when Dryline has none for this year. */
  deadline: ProgramDate | null
}

export interface LfpYears {
  /** The day this answer is for, 'YYYY-MM-DD'. */
  today: string
  lead: LfpLossYear
  other: LfpLossYear
}

export function lfpYears(today: string = todayISO()): LfpYears {
  const thisYear = parseInt(today.slice(0, 4), 10)
  const lastYear = thisYear - 1
  const lastRow = deadlineFor('LFP', lastYear)
  // The rule decides which year leads; only a verified row is ever printed.
  const lastDue = lastRow?.deadline ?? `${thisYear}-03-01`
  const lastOpen = today <= lastDue
  const last = { lossYear: lastYear, open: lastOpen, deadline: lastRow }
  const current = { lossYear: thisYear, open: true, deadline: deadlineFor('LFP', thisYear) }
  return lastOpen
    ? { today, lead: { ...last, role: 'lead' }, other: { ...current, role: 'new' } }
    : { today, lead: { ...current, role: 'lead' }, other: { ...last, role: 'closed' } }
}

/** "Apply by March 1, 2027" — only for an open year with a verified date; otherwise null. */
export function applyByWords(y: LfpLossYear): string | null {
  return y.open && y.deadline ? `Apply by ${fmtDeadlineLong(y.deadline.deadline)}` : null
}

/** "Applications for 2026 losses closed March 1, 2027." — the date only when it is verified. */
export function closedWords(y: LfpLossYear): string {
  return y.deadline
    ? `Applications for ${y.lossYear} losses closed ${fmtDeadlineLong(y.deadline.deadline)}.`
    : `Applications for ${y.lossYear} losses are closed.`
}

// ─── Words that never speak for FSA (Block 74, ruling 4) ─────────────────────
// Dryline reads the U.S. Drought Monitor against FSA's published rule. It does
// not decide who is paid, and it does not know whether an office is taking
// applications today. So no screen says "you're triggered", "signup is open"
// or "don't wait": it says what the drought data meets, and to ask the office,
// with the due date lfpYears() holds — never a date typed into a screen.

/** "Drought data meets the rule for 3 monthly payments." */
export function meetsRuleWords(payments: number): string {
  return `Drought data meets the rule for ${payments} monthly payment${payments !== 1 ? 's' : ''}.`
}

/** "Ask your FSA county office. Applications for 2026 losses are due March 1, 2027." — the date only when it is verified; a closed year says closed. */
export function askFsaWords(y: LfpLossYear): string {
  if (!y.open) return closedWords(y)
  return y.deadline
    ? `Ask your FSA county office. Applications for ${y.lossYear} losses are due ${fmtDeadlineLong(y.deadline.deadline)}.`
    : `Ask your FSA county office when applications for ${y.lossYear} losses are due.`
}
