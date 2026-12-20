// ─── "You asked for this. It's in." (Block 56C) ──────────────────────────────
// A rancher tells PK something through Tell PK. PK builds it, marks the message
// shipped with a short note (scripts/tell-pk.ts), and the person who sent it
// sees one line the next time he opens Today.
//
// This file is the ONE place the rules live — the words, the 30 days, the 140
// and the 80 — read by the routes (app/api/feedback/shipped), the line
// (app/components/ShippedLine.tsx), PK's script and the checks. No migration
// came with this block, so the database holds only the three columns (076);
// what they mean is here and nowhere else.
//
// Pure, and imports nothing from the app, so a script can read it too.

/** The line's first words, exactly as PK wrote them. Painted untransformed. */
export const SHIPPED_TITLE = "You asked for this. It's in."
export const SHIPPED_GOT_IT = 'Got it'
/** A shipped message is shown for this many days after it was marked, then never. */
export const SHIPPED_SHOW_DAYS = 30
/** PK's note: plain text, this many characters at most. */
export const SHIPPED_NOTE_MAX = 140
/** The person's own words: the first this-many characters, then … if cut. */
export const SHIPPED_WROTE_MAX = 80
/** One answer for "not yours" and "no such message", so a guess learns nothing. */
export const SHIPPED_NOT_HERE = 'That message is not here.'

const DAY_MS = 86_400_000

/** Still inside its 30 days? */
export function shippedShows(shippedAt: string | null, nowMs: number = Date.now()): boolean {
  if (!shippedAt) return false
  const at = Date.parse(shippedAt)
  return Number.isFinite(at) && nowMs - at <= SHIPPED_SHOW_DAYS * DAY_MS
}

/** The oldest shipped_at that still shows — what the read asks the table for. */
export function shippedFloor(nowMs: number = Date.now()): string {
  return new Date(nowMs - SHIPPED_SHOW_DAYS * DAY_MS).toISOString()
}

/** His own words on one line: line breaks become spaces, the first 80 characters, then … if cut. Null for a thumb with no words. */
export function wroteCut(message: string | null | undefined): string | null {
  const one = (message ?? '').replace(/\s+/g, ' ').trim()
  if (!one) return null
  const chars = [...one]
  return chars.length <= SHIPPED_WROTE_MAX ? one : `${chars.slice(0, SHIPPED_WROTE_MAX).join('').trimEnd()}…`
}

/** The third line as painted, or null when there were no words. */
export function wroteLine(wrote: string | null): string | null {
  return wrote ? `You wrote: "${wrote}"` : null
}

/** PK's note, checked. Plain text on one line, 1 to 140 characters. */
export function checkNote(raw: string): { ok: true; note: string } | { ok: false; why: string } {
  const note = raw.trim()
  const n = [...note].length
  if (n === 0) return { ok: false, why: 'The note is empty. Say in a few words what went in.' }
  if (/[\u0000-\u001f\u007f]/.test(note)) return { ok: false, why: 'The note has a line break or a tab in it. One line of plain text.' }
  if (n > SHIPPED_NOTE_MAX) return { ok: false, why: `The note is ${n} characters. ${SHIPPED_NOTE_MAX} at most.` }
  return { ok: true, note }
}

export interface ShippedItem { id: number; note: string; wrote: string | null }

// ─── The phone's own memory of "Got it" ──────────────────────────────────────
// With no signal the line still goes away: the id waits here and is sent the
// next time the app opens with signal. Not the outbox — a "Got it" is not a
// record a person made. If it never lands he may see the line once more on
// another phone, which PK ruled acceptable.

/** In lib/private-state's PRIVATE_KEYS: one person's, cleared at sign-out. */
export const SHIPPED_SEEN_KEY = 'dryline_shipped_seen_v1'
const KEEP = 50

export function readSeen(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(SHIPPED_SEEN_KEY) ?? '[]') as unknown
    return Array.isArray(raw) ? raw.filter((v): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0) : []
  } catch { return [] }
}
function writeSeen(ids: number[]): void {
  try { localStorage.setItem(SHIPPED_SEEN_KEY, JSON.stringify(ids.slice(-KEEP))) } catch { /* private mode, or full: the mark is simply sent now or not remembered */ }
}
export function keepSeen(id: number): void { const ids = readSeen(); if (!ids.includes(id)) writeSeen([...ids, id]) }
export function dropSeen(id: number): void { writeSeen(readSeen().filter(x => x !== id)) }
