import { RANCH_TZ } from '@/lib/jobs/format'

// ─── Block 68: the count trail and the calf tally ─────────────────────────────
// The notebook does two things a single count cannot: it shows the last few
// counts at the moment a count comes up short, and it holds the calf tally.
// Every word a person reads about either one is made HERE, once — the sheet,
// the receipt, the bunch's card, the record and the copy all call these — so
// the same count can never read two ways. Pure: no database, no browser.
//
// PK's rule: a bunch of pairs is counted by its COWS. Calves at side never
// change the bunch's head. Nothing in this file writes anything.

export const CALF_TALLY_TYPE = 'calves_counted' as const
export const WORKINGS = ['branding', 'preconditioning', 'other'] as const
export type Working = (typeof WORKINGS)[number]
export const WORKING_WORDS: Record<Working, string> = { branding: 'Branding', preconditioning: 'Preconditioning', other: 'Other' }
export const isWorking = (v: unknown): v is Working => typeof v === 'string' && (WORKINGS as readonly string[]).includes(v)
/** The bunches a calf tally is offered from: pairs, and cows for an outfit that never renamed them. */
export const TALLY_CLASSES: readonly string[] = ['pairs', 'cows']

/** One count, or one calf tally, of one bunch — as the record holds it. */
export interface CountEntry {
  id: string
  lotId: string
  ts: string
  kind: 'count' | 'tally'
  /** Head counted. For a tally: the cows, or null when cows were not counted. */
  counted: number | null
  /** What the bunch held when the entry landed. */
  held: number | null
  working?: Working
  heifers?: number
  steers?: number
  who?: string | null
  place?: string | null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
const n = (k: number) => k.toLocaleString('en-US')
const s = (k: number, one: string, many: string) => `${n(k)} ${k === 1 ? one : many}`

/** An `events` row → the entry, or null when the row is neither kind (or names no bunch). */
export function entryOf(row: { id: string; type: string; ts: string; payload: Record<string, unknown> | null }): CountEntry | null {
  const p = row.payload ?? {}
  const lotId = str(p.herd_lot_id)
  if (!lotId) return null
  if (row.type === 'cattle_counted') {
    const counted = num(p.counted)
    return counted == null ? null : { id: row.id, lotId, ts: row.ts, kind: 'count', counted, held: num(p.expected) }
  }
  if (row.type === CALF_TALLY_TYPE) {
    const heifers = num(p.heifer_calves), steers = num(p.steer_calves)
    if (heifers == null || steers == null) return null
    return { id: row.id, lotId, ts: row.ts, kind: 'tally', counted: num(p.cows), held: num(p.expected), working: isWorking(p.working) ? p.working : 'other', heifers, steers }
  }
  return null
}

const newestFirst = (a: CountEntry, b: CountEntry) => b.ts.localeCompare(a.ts) || b.id.localeCompare(a.id)
const ranchYear = (iso: string | number) => new Date(iso).toLocaleDateString('en-US', { timeZone: RANCH_TZ, year: 'numeric' })

/** "Jun 3" on the ranch's own day — with the year only when it is not this one. */
export function dayWords(iso: string, nowMs: number = Date.now()): string {
  const same = ranchYear(iso) === ranchYear(nowMs)
  return new Date(iso).toLocaleDateString('en-US', { timeZone: RANCH_TZ, month: 'short', day: 'numeric', ...(same ? {} : { year: 'numeric' }) })
}

// ── Part A: the trail ─────────────────────────────────────────────────────────

/**
 * The last three standing counts of one bunch, newest first. A count is a
 * cattle_counted entry or the cows number of a calf tally; a head count that
 * was only SET is not a count and is never passed in here. `self` is the count
 * a receipt is about: it is left out, and so is anything counted after it.
 */
export function trailOf(entries: CountEntry[], lotId: string, self?: { id: string; ts?: string } | null): CountEntry[] {
  return entries
    .filter(e => e.lotId === lotId && e.counted != null && e.id !== self?.id && (!self?.ts || e.ts <= self.ts))
    .sort(newestFirst)
    .slice(0, 3)
}

/** "Last counts: 215 on Jun 3 · 215 on May 20 · 216 on May 1" — or null when there are none. */
export function trailLine(trail: CountEntry[], nowMs: number = Date.now()): string | null {
  if (trail.length === 0) return null
  return `Last counts: ${trail.map(e => `${n(e.counted as number)} on ${dayWords(e.ts, nowMs)}`).join(' · ')}`
}

/** "3 short of 215" · "2 over 215" · "same as the bunch" — short and over are the only words. */
export function shortOrOver(counted: number, held: number): string {
  const d = counted - held
  return d === 0 ? 'same as the bunch' : d < 0 ? `${n(-d)} short of ${n(held)}` : `${n(d)} over ${n(held)}`
}

/** The receipt's first line: "3 short of 215." · "2 over 215." · "215. Same as the bunch." */
export function countVerdict(counted: number, held: number | null): string {
  if (held == null) return `${n(counted)} counted.`
  return counted === held ? `${n(counted)}. Same as the bunch.` : `${shortOrOver(counted, held)}.`
}

// ── Part B: the calf tally ────────────────────────────────────────────────────

export const calvesOf = (e: { heifers?: number; steers?: number }) => (e.heifers ?? 0) + (e.steers ?? 0)

/** "212 calves (104 heifers, 108 steers)" */
export function calvesWords(heifers: number, steers: number, shape: 'colon' | 'paren' = 'paren'): string {
  const total = s(heifers + steers, 'calf', 'calves'), parts = `${s(heifers, 'heifer', 'heifers')}, ${s(steers, 'steer', 'steers')}`
  return shape === 'colon' ? `${total}: ${parts}` : `${total} (${parts})`
}

/**
 * The tally's own lines:
 *   212 calves: 104 heifers, 108 steers.
 *   On 215 cows. 3 cows without a calf at side.
 * The second line needs a cow number — the cows counted, or what the bunch holds.
 */
export function tallyLines(t: { heifers: number; steers: number; cows: number | null; held: number | null }): string[] {
  const lines = [`${calvesWords(t.heifers, t.steers, 'colon')}.`]
  const cows = t.cows ?? t.held
  if (cows == null) return lines
  const d = cows - (t.heifers + t.steers)
  const rest = d === 0 ? 'A calf for every cow.' : d > 0 ? `${s(d, 'cow', 'cows')} without a calf at side.` : `${n(-d)} more ${-d === 1 ? 'calf' : 'calves'} than cows.`
  lines.push(`On ${s(cows, 'cow', 'cows')}. ${rest}`)
  return lines
}

/** What an earlier tally is called: "branding", "preconditioning", or — for Other — "the Sep 3 working". */
export function workingName(e: CountEntry, nowMs: number = Date.now()): string {
  return e.working && e.working !== 'other' ? e.working : `the ${dayWords(e.ts, nowMs)} working`
}

/** The most recent earlier tally of the same bunch in the same calendar year on the ranch — or null. */
export function earlierTally(entries: CountEntry[], self: { id: string; lotId: string; ts: string }): CountEntry | null {
  return entries
    .filter(e => e.kind === 'tally' && e.lotId === self.lotId && e.id !== self.id && e.ts < self.ts && ranchYear(e.ts) === ranchYear(self.ts))
    .sort(newestFirst)[0] ?? null
}

/** "Branding was 212. 3 fewer since branding." · "Same as branding." · "2 more than branding." */
export function sinceLine(earlier: CountEntry, calves: number, nowMs: number = Date.now()): string {
  const name = workingName(earlier, nowMs), was = calvesOf(earlier), d = was - calves
  const head = `${name[0].toUpperCase()}${name.slice(1)} was ${n(was)}.`
  return `${head} ${d === 0 ? `Same as ${name}.` : d > 0 ? `${n(d)} fewer since ${name}.` : `${n(-d)} more than ${name}.`}`
}

/** The latest tally of a bunch in THIS calendar year — the one the card's line reads. */
export function latestTallyThisYear(entries: CountEntry[], lotId: string, nowMs: number = Date.now()): CountEntry | null {
  return entries.filter(e => e.kind === 'tally' && e.lotId === lotId && ranchYear(e.ts) === ranchYear(nowMs)).sort(newestFirst)[0] ?? null
}

/** "Calves at side: 212 (104 heifers, 108 steers), from branding on May 20." */
export function calvesAtSideLine(e: CountEntry, nowMs: number = Date.now()): string {
  const day = dayWords(e.ts, nowMs)
  const from = e.working && e.working !== 'other' ? `${e.working} on ${day}` : `a working on ${day}`
  return `Calves at side: ${n(calvesOf(e))} (${s(e.heifers ?? 0, 'heifer', 'heifers')}, ${s(e.steers ?? 0, 'steer', 'steers')}), from ${from}.`
}

// ── the receipts, whole ───────────────────────────────────────────────────────
// `entries` are the bunch's standing counts and tallies; `self` is the entry the
// receipt is about (it may or may not be among them — it is left out either way).

/**
 * A count's receipt. Not what the bunch held: the verdict, then the trail —
 * and the three choices follow (the route offers them on the same test).
 * What the bunch held: "215. Same as the bunch." and nothing else.
 */
export function countReceipt(entries: CountEntry[], self: CountEntry, nowMs: number = Date.now()): string[] {
  if (self.counted == null) return []
  const lines = [countVerdict(self.counted, self.held)]
  if (self.held != null && self.counted !== self.held) { const t = trailLine(trailOf(entries, self.lotId, self), nowMs); if (t) lines.push(t) }
  return lines
}

/**
 * A calf tally's receipt: its own two lines; the earlier tally of the year, if
 * there is one; and — only when cows were counted and are not what the bunch
 * holds — the count's receipt after them.
 */
export function tallyReceipt(entries: CountEntry[], self: CountEntry, nowMs: number = Date.now()): string[] {
  const heifers = self.heifers ?? 0, steers = self.steers ?? 0
  const lines = tallyLines({ heifers, steers, cows: self.counted, held: self.held })
  const before = earlierTally(entries, self)
  if (before) lines.push(sinceLine(before, heifers + steers, nowMs))
  if (self.counted != null && self.held != null && self.counted !== self.held) lines.push(...countReceipt(entries, self, nowMs))
  return lines
}

/** The three choices are offered when a count was made and is not what the bunch held. */
export const comesUpDifferent = (counted: number | null, held: number | null): boolean => counted != null && held != null && counted !== held

// ── the lines a list reads ────────────────────────────────────────────────────

/** "Branding · 212 calves (104 heifers, 108 steers) on 215 cows" — a tally without its bunch. */
export function tallyWords(e: { working?: Working; heifers?: number; steers?: number; counted: number | null; held: number | null }): string {
  const cows = e.counted ?? e.held
  return `${WORKING_WORDS[e.working ?? 'other']} · ${calvesWords(e.heifers ?? 0, e.steers ?? 0)}${cows == null ? '' : ` on ${s(cows, 'cow', 'cows')}`}`
}

/** "Calves counted · Branding · North pairs · 212 calves (104 heifers, 108 steers) on 215 cows" */
export function tallyActivityLine(p: Record<string, unknown>, bunch: string | null): string {
  const heifers = num(p.heifer_calves), steers = num(p.steer_calves)
  const working = WORKING_WORDS[isWorking(p.working) ? p.working : 'other']
  if (heifers == null || steers == null) return `Calves counted · ${working}${bunch ? ` · ${bunch}` : ''}`
  const cows = num(p.cows) ?? num(p.expected)
  return `Calves counted · ${working}${bunch ? ` · ${bunch}` : ''} · ${calvesWords(heifers, steers)}${cows == null ? '' : ` on ${s(cows, 'cow', 'cows')}`}`
}

/**
 * One row of the bunch's Counts list:
 *   Jun 3 · 212 counted · 3 short of 215 · Haley · North pasture
 *   May 20 · Branding · 212 calves (104 heifers, 108 steers) on 215 cows · Haley · North pasture
 */
export function countsRow(e: CountEntry, nowMs: number = Date.now()): string {
  const body = e.kind === 'tally'
    ? tallyWords(e)
    : `${n(e.counted as number)} counted${e.held == null ? '' : ` · ${shortOrOver(e.counted as number, e.held)}`}`
  return [dayWords(e.ts, nowMs), body, e.who, e.place].filter(Boolean).join(' · ')
}

/** "Counted 212 head of North pairs · 3 short of 215" — the count, in the record's one line. */
export function countActivityLine(counted: number | null, held: number | null, bunch: string | null, suffix = ''): string {
  return `Counted ${counted == null ? 'cattle' : `${n(counted)} head`}${bunch ? ` of ${bunch}` : ''}${held != null && counted != null ? ` · ${shortOrOver(counted, held)}` : ''}${suffix}`
}
