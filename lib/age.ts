// ─── How old, in words (Block 54b; shared with the browser in Block 54c) ─────
// One wording for every age a page states. No server imports: the headline
// lists that load in the browser state their age with the same words.

/** '14 min', '5 hr', '3 days'. An age never rounds up (Block 65): five hours and fifty minutes is '5 hr'. */
export function ageWords(min: number): string {
  return min < 90 ? `${Math.floor(min)} min` : min < 36 * 60 ? `${Math.floor(min / 60)} hr` : `${Math.floor(min / 1_440)} days`
}

/** Headlines older than this say so in words nobody can miss (Block 54c, ruling 2). */
export const NEWS_OLD_MIN = 12 * 60

/**
 * The headlines' as-of, as a person reads it. `asOf` is when the copy on screen
 * was read from its sources: the snapshot's last good run, or the live read.
 */
export function newsAge(asOf: string | null | undefined, nowMs: number = Date.now()): { old: boolean; line: string } | null {
  if (!asOf) return null
  const min = (nowMs - Date.parse(asOf)) / 60_000   // exact: the threshold reads the real age, the words round down
  if (!Number.isFinite(min)) return null
  const m = Math.max(0, min)
  if (m > NEWS_OLD_MIN) return { old: true, line: `These headlines are ${ageWords(m)} old.` }
  return { old: false, line: m < 1 ? 'Headlines read just now' : `Headlines read ${ageWords(m)} ago` }
}
