import { LOT_CLASS_LABELS, type LotClass } from '@/lib/herd'
import { RANCH_TZ } from '@/lib/jobs/format'
import { dayWords } from './counts'
import { splitGroup } from './split'

// ─── Block 72: some head leave one bunch and JOIN another ─────────────────────
// At calving, cows leave the heavies as pairs and join a bunch of pairs that is
// already there; later some of those pairs move on to the next bunch of pairs.
// A split always made a NEW bunch. This is the move that was missing.
//
// THE DATABASE ALREADY DOES IT. record_group_action (071, 072) takes a split
// whose group names a bunch that exists: it adds the head there, takes them off
// the source, refuses more than the source holds, a bunch joining itself and a
// bunch that is not on the ranch, checks the source's head has not moved, and
// writes both bunches' head before and after on the one record. So there is no
// arithmetic here and no rule: this file is the SHAPE of the request and every
// WORD a person reads about it — sheet, receipt, card, Today, record, copy.
//
// One action, two names, by what the two bunches are: out of Cows or Heifers into
// Pairs is "Paired out"; anything else is "Moved to a bunch". Which one it was is
// written on the record when it is made (Block 75, `join_kind`), so a bunch given
// a new class later cannot change what an old record says. A record from before
// that carries none and is read from the two classes. Pure: no database, no browser.

export type JoinKind = 'pair_out' | 'move'
export const JOIN_KIND_WORDS: Record<JoinKind, string> = { pair_out: 'Paired out', move: 'Moved to a bunch' }
export const JOIN_ACTION_WORDS: Record<JoinKind, string> = { pair_out: 'Pair out', move: 'Move some to another bunch' }
/** The classes that calve: cows, and first-calf heifers. Old cows do not (PK). */
export const pairsOut = (klass: string | null | undefined): boolean => klass === 'cows' || klass === 'heifers'
export const joinKind = (from: string | null | undefined, to: string | null | undefined): JoinKind =>
  pairsOut(from) && to === 'pairs' ? 'pair_out' : 'move'

const n = (k: number) => k.toLocaleString('en-US')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
/** "12 pairs" for a pair-out, "12 head" for a plain move. */
export const movedWords = (kind: JoinKind, head: number) => (kind === 'pair_out' ? `${n(head)} ${head === 1 ? 'pair' : 'pairs'}` : `${n(head)} head`)
/** "400 left in Heavies." · "None left in Heavies." */
export const leftLine = (left: number, name: string) => (left === 0 ? `None left in ${name}.` : `${n(left)} left in ${name}.`)

// ── the record, read back ─────────────────────────────────────────────────────

export interface Move {
  id: string
  ts: string
  kind: JoinKind
  head: number
  fromId: string
  from: string
  fromBefore: number | null
  fromAfter: number | null
  toId: string
  to: string
  toBefore: number | null
  toAfter: number | null
  /** The bunch they joined was made by this same record ("+ New bunch of pairs"). */
  made: boolean
}

/** What a bunch is today — its name and its class. Null when the ranch no longer holds it. */
export type BunchOf = (id: string) => { name?: string | null; class: string } | null
/** The kind the record itself carries, or null on one made before Block 75. */
export const keptKind = (p: Record<string, unknown> | null | undefined): JoinKind | null =>
  (p?.join_kind === 'pair_out' || p?.join_kind === 'move' ? p.join_kind : null)
const nameOf = (b: { name?: string | null; class: string } | null, kept: string | null) =>
  b ? (b.name?.trim() || LOT_CLASS_LABELS[b.class as LotClass] || b.class) : (kept ? LOT_CLASS_LABELS[kept as LotClass] ?? kept : 'a bunch')

/**
 * A working, read as a move between two bunches — or null when it is not one.
 * It is one when a split sent its head into a single bunch that already stood;
 * and when cows or heifers left as pairs into a bunch the same record made, which is the
 * first pair-out of a season. Any other split that made a bunch is a split.
 */
export function moveOf(row: { id: string; ts: string; type: string; payload: Record<string, unknown> | null }, bunchOf: BunchOf): Move | null {
  const p = row.payload ?? {}
  if (row.type !== 'group_action' || p.action !== 'split') return null
  const results = Array.isArray(p.results) ? p.results as Record<string, unknown>[] : []
  const fromId = str(p.source_lot_id)
  if (results.length !== 1 || !fromId) return null
  const r = results[0], toId = str(r.lot_id), head = num(r.head)
  if (!toId || head == null) return null
  const src = bunchOf(fromId), dst = bunchOf(toId)
  const made = r.created === true
  const kind = keptKind(p) ?? joinKind(src?.class, str(r.class) ?? dst?.class)
  if (made && kind !== 'pair_out') return null
  return {
    id: row.id, ts: row.ts, kind, head, made,
    fromId, from: nameOf(src, str(p.source_name)), fromBefore: num(p.source_head_before), fromAfter: num(p.source_head_after),
    toId, to: nameOf(dst, str(r.name)), toBefore: num(r.head_before), toAfter: num(r.head_after),
  }
}

// ── the tally: paired out of one bunch, this calendar year ────────────────────

const ranchYear = (when: string | number) => new Date(when).toLocaleDateString('en-US', { timeZone: RANCH_TZ, year: 'numeric' })

/**
 * The standing pair-outs from one bunch in the ranch's calendar year of `nowMs`:
 * how many, and the day of the first. Null when there are none. `moves` are
 * standing records only — a deleted or corrected one is never passed in.
 */
export function pairedOut(moves: Move[], lotId: string, nowMs: number = Date.now()): { total: number; since: string; latest: string } | null {
  const mine = moves.filter(m => m.kind === 'pair_out' && m.fromId === lotId && ranchYear(m.ts) === ranchYear(nowMs))
  if (mine.length === 0) return null
  const days = mine.map(m => m.ts).sort()
  return { total: mine.reduce((s, m) => s + m.head, 0), since: days[0], latest: days[days.length - 1] }
}

/** "215 paired out of Heavies since Mar 1." */
export const sinceLine = (t: { total: number; since: string }, name: string, nowMs: number = Date.now()) =>
  `${n(t.total)} paired out of ${name} since ${dayWords(t.since, nowMs)}.`
/** The source's card: "Calving: 215 paired out since Mar 1 · 400 left." */
export const calvingLine = (t: { total: number; since: string }, left: number, nowMs: number = Date.now()) =>
  `Calving: ${n(t.total)} paired out since ${dayWords(t.since, nowMs)} · ${n(left)} left.`
/** Today's row: "Heavies · 400 left" */
export const calvingRowWords = (name: string, left: number) => `${name} · ${n(left)} left`
/** Today keeps a bunch's row this many days after its last pair-out, then it is gone. */
export const CALVING_ROW_DAYS = 14

// ── the receipt and the record's one line ─────────────────────────────────────

/**
 *   12 pairs out to North pairs.                 12 head from Yearlings to South yearlings.
 *   400 left in Heavies. North pairs is now 227.  88 left in Yearlings. South yearlings is now 112.
 *   215 paired out of Heavies since Mar 1.
 *
 * A move dated before a bunch's latest head count moves no head there: the count
 * already took it in (066's arithmetic). `counted` carries the day of that count
 * for each bunch it is true of, and the receipt says so and claims no number.
 */
export function joinReceipt(m: Move, tally: { total: number; since: string } | null, nowMs: number = Date.now(), counted: { from?: string | null; to?: string | null } = {}): string[] {
  const lines = [m.kind === 'pair_out' ? `${movedWords(m.kind, m.head)} out to ${m.to}.` : `${movedWords(m.kind, m.head)} from ${m.from} to ${m.to}.`]
  if (counted.from || counted.to) {
    const says = ['The move is on the record.']
    if (counted.from) says.push(setByCount(m.from, counted.from, nowMs))
    else if (m.fromAfter != null) says.push(leftLine(m.fromAfter, m.from))
    if (counted.to) says.push(setByCount(m.to, counted.to, nowMs))
    else if (m.toAfter != null) says.push(`${m.to} is now ${n(m.toAfter)}.`)
    lines.push(says.join(' '))
  } else if (m.fromAfter != null) lines.push(`${leftLine(m.fromAfter, m.from)}${m.toAfter == null ? '' : ` ${m.to} is now ${n(m.toAfter)}.`}`)
  if (m.kind === 'pair_out' && tally) lines.push(sinceLine(tally, m.from, nowMs))
  return lines
}

/** "The head of Heavies was set by the count on Mar 5." */
export const setByCount = (name: string, countTs: string, nowMs: number = Date.now()) => `The head of ${name} was set by the count on ${dayWords(countTs, nowMs)}.`

/** "Paired out · 12 pairs · Heavies → North pairs · 400 left" */
export function joinLine(m: Pick<Move, 'kind' | 'head' | 'from' | 'to' | 'fromAfter'>): string {
  return `${JOIN_KIND_WORDS[m.kind]} · ${movedWords(m.kind, m.head)} · ${m.from} → ${m.to}${m.fromAfter == null ? '' : ` · ${n(m.fromAfter)} left`}`
}

// ── the request ───────────────────────────────────────────────────────────────

type Bunch = { id: string; name?: string | null; class: LotClass; head_count: number }

/** Is this outbox body one of these moves? `join` is the phone's own note; the ranch ignores it. */
export const isJoinBody = (b: Record<string, unknown>): boolean => b.type === 'group_action' && b.action === 'split' && b.join === true

/**
 * The whole request, ready for the outbox. It is a split, and 071 does the
 * arithmetic: counted and stay go as zero and are not read. `to` is a bunch that
 * stands, or the name of a new bunch of pairs — made by the split that exists.
 * expected_head is what this phone believes the source holds; the database
 * refuses the move if the bunch has changed since.
 */
export function joinBody(input: { id: string; source: Bunch; head: number; to: Bunch | { name: string }; ts?: string }): Record<string, unknown> {
  return {
    id: input.id,
    type: 'group_action',
    action: 'split',
    join: true,
    source_lot_id: input.source.id,
    expected_head: input.source.head_count,
    counted: 0,
    stay: 0,
    results: ['id' in input.to ? { lot_id: input.to.id, head: input.head } : splitGroup(input.head, input.to.name, 'pairs')],
    ...(input.ts ? { ts: input.ts } : {}),
  }
}

// ── what this phone is still holding ──────────────────────────────────────────

interface Held { state: string; body: Record<string, unknown>; syncedAt?: number; ingestedAt?: string }

/**
 * Head these moves take off and put on each bunch, for the ones the list on
 * screen has not heard of yet: a move still on the phone, and one the ranch took
 * after the list was read (`isNews` says which those are). A refused move moves
 * nothing. Laid over a bunch's head so the card and the next sheet read right
 * with no signal — never sent anywhere but as the next move's expected head.
 */
export function heldHeads(items: Held[], isNews: (i: Held) => boolean): Map<string, number> {
  const out = new Map<string, number>()
  const add = (id: string, d: number) => out.set(id, (out.get(id) ?? 0) + d)
  for (const i of items) {
    if (!isJoinBody(i.body) || i.state === 'failed') continue
    if (i.state === 'synced' && !isNews(i)) continue
    const from = str(i.body.source_lot_id)
    const g = (Array.isArray(i.body.results) ? i.body.results[0] : null) as Record<string, unknown> | null
    const head = num(g?.head)
    if (!from || head == null) continue
    add(from, -head)
    const to = str(g?.lot_id)
    if (to) add(to, head)
  }
  return out
}

// ── the last bunch this one's head went into, kept on the phone ───────────────
export const JOIN_LAST_KEY = 'dryline_join_last_v1'
export function readJoinLast(sourceId: string): string {
  try { const v = JSON.parse(localStorage.getItem(JOIN_LAST_KEY) ?? '{}') as Record<string, unknown>; return typeof v[sourceId] === 'string' ? v[sourceId] as string : '' } catch { return '' }
}
export function writeJoinLast(sourceId: string, toId: string): void {
  try { const v = JSON.parse(localStorage.getItem(JOIN_LAST_KEY) ?? '{}') as Record<string, string>; localStorage.setItem(JOIN_LAST_KEY, JSON.stringify({ ...v, [sourceId]: toId })) } catch { /* full, or private mode: the second use asks again */ }
}
