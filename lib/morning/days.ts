// ─── The days he comes back (Block 51, ruling 3) ─────────────────────────────
// One anonymous measure: the last seven calendar days this phone opened the
// morning page. A list of day keys in localStorage — no account, no id, nothing
// personal — and one Vercel event a day carrying how many of the seven it is.
// Pure, so a harness can lock the arithmetic without a browser.

export const MORNING_DAYS_KEY = 'dryline_morning_days'
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** 'YYYY-MM-DD' `n` days before a day key. */
function daysBefore(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Today's open against what the phone had stored. `fresh` is true the first
 * time a day is seen — the only time the event is sent — and `days` is the
 * list to store: today plus whichever of the six days before it were opened.
 */
export function noteMorningOpen(today: string, stored: unknown): { days: string[]; fresh: boolean } {
  const had = Array.isArray(stored) ? stored.filter((d): d is string => typeof d === 'string' && DAY.test(d)) : []
  const floor = daysBefore(today, 6)
  const kept = [...new Set(had)].filter(d => d >= floor && d <= today).sort()
  if (kept.includes(today)) return { days: kept, fresh: false }
  return { days: [...kept, today], fresh: true }
}
