import { MANUAL_EVENT_LABELS, WATER_WORDS, isManualEventType, isWaterState } from '@/lib/manual-log'
import { GROUP_ACTION_LABELS, GROUP_ACTION_TYPE, isGroupAction } from '@/lib/cattle/kinds'
import { JOIN_KIND_WORDS, moveOf, type Move } from '@/lib/cattle/join'
import { CALF_TALLY_TYPE, WORKING_WORDS, isWorking, tallyActivityLine, type Working } from '@/lib/cattle/counts'
import { LOT_CLASS_LABELS, LOT_PURPOSE_LABELS, isLotPurpose, type LotClass } from '@/lib/herd'
import { kindLabel } from '@/lib/places/kinds'
import { RANCH_TZ, dayKey } from '@/lib/jobs/format'

// ─── A copy of your records (Block 71) ────────────────────────────────────────
// The ranch's own rows in, plain files out. PURE: no database, no clock but the
// one handed in, so the same rows always make the same files and the checks can
// read every word of it.
//
// ONE SPEC, TWO READERS. Every file is a list of columns, and each column says
// what it means. The .csv header and the README line for it are written from
// that one list, so a column can never be in a file and missing from the page
// that explains it.
//
// THE RECORD AS ENTERED. Nothing here adds, nets or concludes: no hay on hand,
// no run-out day, no value. The one number that is a standing figure and not an
// entry is a bunch's head today, and README says where it comes from.
//
// NOTHING IS DROPPED. A corrected entry, a removed one and a deleted one (while
// the trash still holds it) are all rows, marked. An entry of a kind this file
// does not know is still a row in record.csv, named by its stored kind.

export interface CopyEvent {
  id: string
  type: string
  ts: string
  created_at: string | null
  user_id: string | null
  payload: Record<string, unknown> | null
  supersedes_event_id: string | null
  superseded_by: string | null
  voided_at: string | null
  correction_reason: string | null
  deleted_at: string | null
  deleted_by: string | null
}
export interface CopyLot {
  id: string
  name: string | null
  class: string
  head_count: number | null
  avg_weight: number | null
  weight_unit: string | null
  purpose: string | null
  place_id: string | null
  created_at: string | null
  updated_at: string | null
  retired_at: string | null
  deleted_at: string | null
}
export interface CopyPlace {
  id: string
  name: string
  kind: string
  acres: number | null
  parent_id: string | null
  geometry: unknown
  created_at: string | null
  updated_at: string | null
  retired_at: string | null
  deleted_at: string | null
}
export interface CopyMember { user_id: string; role: string; created_at: string | null }

export interface CopyInput {
  ranchName: string
  madeAt: Date
  events: CopyEvent[]
  lots: CopyLot[]
  places: CopyPlace[]
  members: CopyMember[]
  /** A person's name as set in Dryline. Never an email address: the reader asks for names only. */
  personNames: Record<string, string | null>
  /** The app's own one line for an entry it lists on the record; null for an entry it does not. */
  describe?: (e: CopyEvent) => string | null
}

export interface CopyFile { name: string; text: string }
export interface Copy { fileName: string; files: CopyFile[]; rows: Record<string, number> }

type Cell = string | number | null | undefined
type Kind = 'text' | 'number' | 'day'
interface Column<R> { key: string; kind: Kind; means: string; get: (r: R) => Cell }
interface Sheet<R> { name: string; about: string; columns: Column<R>[]; rows: R[] }

// ── small readers ─────────────────────────────────────────────────────────────
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const yes = (b: boolean) => (b ? 'yes' : 'no')
const dayOf = (iso: string | null | undefined): string | null => (iso && !Number.isNaN(Date.parse(iso)) ? dayKey(iso) : null)
/** 14:05 — the ranch's clock, twenty-four hours so a sheet sorts it. */
const timeOf = (iso: string | null | undefined): string | null => {
  if (!iso || Number.isNaN(Date.parse(iso))) return null
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: RANCH_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso))
  const get = (k: string) => parts.find(p => p.type === k)?.value ?? '00'
  return `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}`
}
const utcOf = (iso: string | null | undefined): string | null => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toISOString().replace(/\.\d{3}Z$/, 'Z') : null)

// ── csv ───────────────────────────────────────────────────────────────────────
// What Excel and Numbers both open cleanly: UTF-8 with the mark Excel needs,
// commas, CRLF, every piece of text in quotes, numbers bare with no thousands
// commas, days as YYYY-MM-DD. An absent value is an empty cell, never a zero.
const BOM = '\uFEFF'
/** A sheet reads a cell that starts with one of these as a formula; one space in front keeps a person's words as words. */
const FORMULA_START = /^[=+\-@\t\r]/
function cell(v: Cell, kind: Kind): string {
  if (v == null || v === '') return ''
  if (kind === 'number') return typeof v === 'number' && Number.isFinite(v) ? String(v) : ''
  const s = String(v)
  if (kind === 'day') return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''
  return `"${(FORMULA_START.test(s) ? ` ${s}` : s).replace(/"/g, '""')}"`
}
function toCsv<R>(sheet: Sheet<R>): string {
  const lines = [sheet.columns.map(c => c.key).join(',')]
  for (const r of sheet.rows) lines.push(sheet.columns.map(c => cell(c.get(r), c.kind)).join(','))
  return BOM + lines.join('\r\n') + '\r\n'
}

/** dryline-test-ranch-2026-12-20.zip — the ranch's name in letters a file name can hold. */
export function copyFileName(ranchName: string, madeAt: Date): string {
  const slug = ranchName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'ranch'
  return `dryline-${slug}-${dayKey(madeAt.getTime())}.zip`
}

// ── kinds, in the ranch's words ───────────────────────────────────────────────
const HAY_TYPES = ['hay_fed', 'hay_inventory', 'bales_stacked', 'feed_skipped', 'usual_feeding', 'usual_ok', 'turnout']
const CATTLE_TYPES = ['cattle_moved', GROUP_ACTION_TYPE, 'cattle_counted', 'head_count_set', 'cattle_worked', 'bunch_seen', CALF_TALLY_TYPE]

function kindWords(e: CopyEvent): string {
  const p = e.payload ?? {}
  switch (e.type) {
    case GROUP_ACTION_TYPE: return isGroupAction(p.action) ? GROUP_ACTION_LABELS[p.action] : 'Cattle worked'
    case 'cattle_moved': return p.placement === true ? 'Cattle placed' : 'Cattle moved'
    case 'head_count_set': return 'Head count set'
    case 'turnout': return 'Turnout day'
    case 'usual_feeding': return num(p.bales) === 0 ? 'Usual feeding stopped' : 'Usual feeding set'
    case 'usual_ok': return 'Usual feeding still right'
    default: return isManualEventType(e.type) ? MANUAL_EVENT_LABELS[e.type] : e.type.replace(/_/g, ' ')
  }
}

export function buildCopy(input: CopyInput): Copy {
  const { ranchName, madeAt } = input

  // People: the name set in Dryline, and for someone who never set one a plain
  // "Person 2" — never the email address the app falls back to on screen.
  const everyone: string[] = []
  const seen = new Set<string>()
  const meet = (id: string | null | undefined) => { if (id && !seen.has(id)) { seen.add(id); everyone.push(id) } }
  const members = [...input.members].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.user_id.localeCompare(b.user_id))
  members.forEach(m => meet(m.user_id))
  const events = [...input.events].sort((a, b) => a.ts.localeCompare(b.ts) || (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
  events.forEach(e => { meet(e.user_id); meet(e.deleted_by) })
  const personName = new Map<string, string>()
  everyone.forEach((id, i) => personName.set(id, input.personNames[id]?.trim() || `Person ${i + 1}`))
  const person = (id: string | null | undefined) => (id ? personName.get(id) ?? null : null)

  const lots = new Map(input.lots.map(l => [l.id, l]))
  const places = new Map(input.places.map(p => [p.id, p]))
  const classWords = (c: string) => LOT_CLASS_LABELS[c as LotClass] ?? c.replace(/_/g, ' ')
  const lotName = (id: unknown): string | null => { const l = lots.get(str(id) ?? ''); return l ? (l.name?.trim() || classWords(l.class)) : null }
  const placeName = (id: unknown): string | null => places.get(str(id) ?? '')?.name ?? null

  // Block 72: a working that sent head into a bunch already standing — a pair-out, or a plain move to a bunch.
  // Its kind stands on the record, or on an older one comes from what the two bunches are; read once per entry.
  const joins = new Map<string, Move | null>()
  const joinOf = (e: CopyEvent): Move | null => {
    if (e.type !== GROUP_ACTION_TYPE) return null
    if (!joins.has(e.id)) joins.set(e.id, moveOf({ id: e.id, ts: e.ts, type: e.type, payload: e.payload ?? {} }, id => lots.get(id) ?? null))
    return joins.get(e.id) ?? null
  }
  const kindOf = (e: CopyEvent): string => { const j = joinOf(e); return j ? JOIN_KIND_WORDS[j.kind] : kindWords(e) }
  // The bunch they joined: the same four columns in record.csv and cattle-moves.csv. The bunch they left is in bunch, head_before and head_after.
  const joinCols: Column<CopyEvent>[] = [
    { key: 'to_bunch', kind: 'text', means: 'For Paired out or Moved to a bunch: the bunch the head joined, by name.', get: e => { const j = joinOf(e); return j ? lotName(j.toId) ?? j.to : null } },
    { key: 'to_bunch_id', kind: 'text', means: "Dryline's id for that bunch. Matches bunch_id in cattle.csv.", get: e => { const j = joinOf(e); return j && lotName(j.toId) ? j.toId : null } },
    { key: 'to_head_before', kind: 'number', means: 'For Paired out or Moved to a bunch: the head the bunch they joined held before. Unit: head.', get: e => joinOf(e)?.toBefore ?? null },
    { key: 'to_head_after', kind: 'number', means: 'For Paired out or Moved to a bunch: the head the bunch they joined held after. Unit: head.', get: e => joinOf(e)?.toAfter ?? null },
  ]

  // ── the marks every entry carries ──
  const stands = (e: CopyEvent) => !e.deleted_at && !e.superseded_by && !e.voided_at
  type E = CopyEvent
  const P = (e: E) => e.payload ?? {}
  const lead: Column<E>[] = [
    { key: 'record_id', kind: 'text', means: "Dryline's own id for the entry. The same entry has the same id in every file.", get: e => e.id },
    { key: 'day', kind: 'day', means: 'The day the work happened, on the ranch (Mountain time).', get: e => dayOf(e.ts) },
    { key: 'time', kind: 'text', means: 'The time the work happened, Mountain time, on a 24-hour clock.', get: e => timeOf(e.ts) },
    { key: 'time_utc', kind: 'text', means: 'The same moment in UTC.', get: e => utcOf(e.ts) },
    { key: 'who', kind: 'text', means: 'Who entered it, by the name set in Dryline.', get: e => person(e.user_id) },
  ]
  const marks: Column<E>[] = [
    { key: 'counts', kind: 'text', means: 'yes if this entry stands today. no if it was corrected, removed or deleted.', get: e => yes(stands(e)) },
    { key: 'corrects_id', kind: 'text', means: 'If this entry was made to correct an older one, the record_id of the older one.', get: e => e.supersedes_event_id },
    { key: 'corrected_by_id', kind: 'text', means: 'If this entry was later corrected or removed, the record_id of the entry that did it.', get: e => e.superseded_by },
    { key: 'correction_reason', kind: 'text', means: 'The reason given for the correction, if one was typed.', get: e => e.correction_reason },
    { key: 'removed', kind: 'text', means: 'yes if this row is a removal: it cancels the entry in corrects_id and counts for nothing itself.', get: e => yes(!!e.voided_at) },
    { key: 'deleted_day', kind: 'day', means: 'The day it was deleted (Mountain time). Empty if it was not deleted.', get: e => dayOf(e.deleted_at) },
    { key: 'deleted_utc', kind: 'text', means: 'The moment it was deleted, in UTC.', get: e => utcOf(e.deleted_at) },
    { key: 'deleted_by', kind: 'text', means: 'Who deleted it.', get: e => person(e.deleted_by) },
  ]
  const bunchCols = (id: (e: E) => unknown, means = 'The bunch, by name. A bunch with no name is called by its class.'): Column<E>[] => [
    { key: 'bunch', kind: 'text', means, get: e => lotName(id(e)) },
    { key: 'bunch_id', kind: 'text', means: "Dryline's id for that bunch. Matches bunch_id in cattle.csv.", get: e => (lotName(id(e)) ? str(id(e)) : null) },
  ]
  const placeCols = (id: (e: E) => unknown, means = 'The place, by name.'): Column<E>[] => [
    { key: 'place', kind: 'text', means, get: e => placeName(id(e)) },
    { key: 'place_id', kind: 'text', means: "Dryline's id for that place. Matches place_id in places.csv.", get: e => (placeName(id(e)) ? str(id(e)) : null) },
  ]
  const anyBunch = (e: E) => P(e).herd_lot_id ?? P(e).lot_id ?? P(e).source_lot_id
  const anyPlace = (e: E) => P(e).place_id ?? P(e).to_place_id

  // ── the one line an entry reads as ──
  const ownWords = (e: E): string => {
    const p = P(e)
    switch (e.type) {
      case 'head_count_set': { const a = num(p.head_after), b = num(p.head_before), l = lotName(p.lot_id); return `Head count${l ? ` of ${l}` : ''} set${a == null ? '' : ` to ${a}`}${b == null ? '' : ` (was ${b})`}` }
      case 'turnout': return `Turnout day set${str(p.date) ? ` to ${str(p.date)}` : ''}`
      case 'usual_feeding': {
        const b = num(p.bales), l = lotName(p.herd_lot_id), every = num(p.every), from = str(p.from)
        if (b === 0) return `Usual feeding stopped${l ? ` for ${l}` : ''}${from ? ` from ${from}` : ''}`
        return `Usual feeding set${b == null ? '' : `: ${b} ${b === 1 ? 'bale' : 'bales'}`}${every == null ? '' : every === 1 ? ' every day' : ` every ${every} days`}${l ? ` to ${l}` : ''}${from ? ` from ${from}` : ''}`
      }
      case 'usual_ok': return 'Usual feeding checked: still right'
      case CALF_TALLY_TYPE: return tallyActivityLine(p, lotName(p.herd_lot_id))
      default: return kindOf(e)
    }
  }
  const words = (e: E): string => {
    const said = input.describe?.(e)
    return said && said.trim() ? said : ownWords(e)
  }
  const quantity = (e: E): { n: number | null; unit: string | null } => {
    const p = P(e)
    const q = (v: unknown, unit: string) => ({ n: num(v), unit: num(v) == null ? null : unit })
    switch (e.type) {
      case 'rain': return q(p.inches, 'inches')
      case 'hay_fed': case 'hay_inventory': case 'usual_feeding': return q(p.bales, 'bales')
      case 'bales_stacked': return q(p.count, 'bales')
      case 'cattle_moved': case 'cattle_worked': return q(p.head, 'head')
      case GROUP_ACTION_TYPE: { const j = joinOf(e); return j ? q(j.head, 'head') : q(p.counted, 'head') }   // Block 72: for head that joined a bunch, the head that went
      case 'cattle_counted': return q(p.counted, 'head')
      case 'head_count_set': return q(p.head_after, 'head')
      case CALF_TALLY_TYPE: { const h = num(p.heifer_calves), st = num(p.steer_calves); return h == null || st == null ? { n: null, unit: null } : { n: h + st, unit: 'calves' } }
      default: return { n: null, unit: null }
    }
  }
  const noteOf = (e: E) => str(P(e).note) ?? (e.type === 'cattle_worked' ? str(P(e).what) : null)
  // Block 68: the calf tally's own four columns — the same four in record.csv and cattle-moves.csv.
  const isTally = (e: E) => e.type === CALF_TALLY_TYPE
  const tallyCols: Column<E>[] = [
    { key: 'working', kind: 'text', means: 'For calves counted: which working it was. Branding, Preconditioning or Other.', get: e => (isTally(e) ? WORKING_WORDS[isWorking(P(e).working) ? (P(e).working as Working) : 'other'] : null) },
    { key: 'cows_counted', kind: 'number', means: 'For calves counted: the cows counted at that working. Empty when the cows were not counted. Unit: head.', get: e => (isTally(e) ? num(P(e).cows) : null) },
    { key: 'heifer_calves', kind: 'number', means: 'For calves counted: heifer calves. Unit: calves.', get: e => (isTally(e) ? num(P(e).heifer_calves) : null) },
    { key: 'steer_calves', kind: 'number', means: "For calves counted: steer calves. Calves are never part of a bunch's head count. Unit: calves.", get: e => (isTally(e) ? num(P(e).steer_calves) : null) },
  ]

  // ── record.csv: every entry, one row each, oldest first ──
  const record: Sheet<E> = {
    name: 'record.csv',
    about: "Every entry a person made on the ranch's record, one row each, oldest first.",
    rows: events,
    columns: [
      ...lead.slice(0, 4),
      { key: 'entered_day', kind: 'day', means: 'The day it was entered on the phone (Mountain time). Later than day when someone wrote it down afterward.', get: e => dayOf(e.created_at) },
      { key: 'entered_time', kind: 'text', means: 'The time it was entered on the phone, Mountain time.', get: e => timeOf(e.created_at) },
      { key: 'entered_utc', kind: 'text', means: 'The moment it was entered, in UTC.', get: e => utcOf(e.created_at) },
      lead[4],
      { key: 'kind', kind: 'text', means: 'What kind of entry it is: Hay fed, Rain, Cattle moved, Paired out, Note and so on.', get: kindOf },
      ...bunchCols(anyBunch, 'The bunch the entry is about, by name. A bunch with no name is called by its class.'),
      ...placeCols(anyPlace, 'The place the entry is about, by name. For a move, where the cattle went.'),
      { key: 'number', kind: 'number', means: 'The number entered: bales, inches of rain, head, or calves. The unit column says which.', get: e => quantity(e).n },
      { key: 'unit', kind: 'text', means: 'What the number counts: bales, inches, head or calves.', get: e => quantity(e).unit },
      ...tallyCols,
      ...joinCols,
      { key: 'words', kind: 'text', means: 'The entry in one line, the way Dryline shows it.', get: words },
      { key: 'note', kind: 'text', means: "The person's own words, where they typed any.", get: noteOf },
      ...marks,
    ],
  }

  // ── hay.csv ──
  const usualLots = (e: E): string[] => (Array.isArray(P(e).herd_lot_ids) ? (P(e).herd_lot_ids as unknown[]).filter((v): v is string => typeof v === 'string') : [])
  const hayBunch = (e: E) => (e.type === 'usual_ok' ? usualLots(e).map(id => lotName(id)).filter(Boolean).join('; ') || null : lotName(P(e).herd_lot_id))
  const hayBunchId = (e: E) => (e.type === 'usual_ok' ? usualLots(e).filter(id => lotName(id)).join('; ') || null : lotName(P(e).herd_lot_id) ? str(P(e).herd_lot_id) : null)
  const hay: Sheet<E> = {
    name: 'hay.csv',
    about: 'Hay: counts of bales on hand, bales stacked, feedings, skipped feedings, the usual feeding set and stopped, and the turnout day.',
    rows: events.filter(e => HAY_TYPES.includes(e.type)),
    columns: [
      ...lead,
      { key: 'kind', kind: 'text', means: 'Hay fed, Bales on hand, Bales stacked, Skipped feeding, Usual feeding set, Usual feeding stopped, Usual feeding still right, or Turnout day.', get: kindWords },
      { key: 'bales', kind: 'number', means: 'Bales: fed, counted on hand, stacked, or the amount of a usual feeding. Unit: bales.', get: e => (e.type === 'bales_stacked' ? num(P(e).count) : num(P(e).bales)) },
      { key: 'bunch', kind: 'text', means: 'The bunch that was fed, by name. More than one is split with a semicolon.', get: hayBunch },
      { key: 'bunch_id', kind: 'text', means: "Dryline's id for that bunch. Matches bunch_id in cattle.csv.", get: hayBunchId },
      ...placeCols(e => P(e).place_id, 'Where: the place fed at, or the stack that was counted.'),
      { key: 'from_stack', kind: 'text', means: 'The stack the hay came from, if one was picked.', get: e => placeName(P(e).stock_place_id) },
      { key: 'from_stack_id', kind: 'text', means: "Dryline's id for that stack. Matches place_id in places.csv.", get: e => (placeName(P(e).stock_place_id) ? str(P(e).stock_place_id) : null) },
      { key: 'count_day', kind: 'day', means: 'For a count of bales on hand: the day the count is good for.', get: e => (e.type === 'hay_inventory' ? str(P(e).as_of) : null) },
      { key: 'every_days', kind: 'number', means: 'For a usual feeding: fed every this many days. 1 is every day. Unit: days.', get: e => (e.type === 'usual_feeding' ? num(P(e).every) : null) },
      { key: 'starts_day', kind: 'day', means: 'For a usual feeding: the first day it applies.', get: e => (e.type === 'usual_feeding' ? str(P(e).from) : null) },
      { key: 'turnout_day', kind: 'day', means: 'For a turnout day: the day the cattle go to grass.', get: e => (e.type === 'turnout' ? str(P(e).date) : null) },
      { key: 'note', kind: 'text', means: "The person's own words, where they typed any.", get: noteOf },
      ...marks,
    ],
  }

  // ── cattle-moves.csv ──
  const wentTo = (e: E): string | null => {
    const results = Array.isArray(P(e).results) ? (P(e).results as { name?: unknown; head?: unknown; created?: unknown }[]) : []
    const parts = results.map(r => { const h = num(r.head), n = str(r.name); return h == null || !n ? null : `${h} to ${n}${r.created === true ? ' (new bunch)' : ''}` }).filter(Boolean)
    return parts.length ? parts.join('; ') : null
  }
  const isMove = (e: E) => e.type === 'cattle_moved'
  const moves: Sheet<E> = {
    name: 'cattle-moves.csv',
    about: 'Cattle: moves, bunches placed, splits, pairs put out, head moved between bunches and other workings, counts, calves counted, head counts set, cattle worked and cattle seen.',
    rows: events.filter(e => CATTLE_TYPES.includes(e.type)),
    columns: [
      ...lead,
      { key: 'kind', kind: 'text', means: 'Cattle moved, Cattle placed, Split, Paired out, Moved to a bunch, Preg check, Sorted, Weaned, Shipped, Cattle counted, Calves counted, Head count set, Cattle worked, or Seen. Paired out is cows or heifers leaving a bunch as pairs and joining a bunch of pairs; Moved to a bunch is any other head leaving one bunch and joining another.', get: kindOf },
      ...bunchCols(anyBunch, 'The bunch, by name. For a split or a working, the bunch it started from.'),
      { key: 'head', kind: 'number', means: 'Head moved or worked. For Paired out or Moved to a bunch: the head that left one bunch and joined the other (a pair is counted by its cow). Unit: head.', get: e => (isMove(e) || e.type === 'cattle_worked' ? num(P(e).head) : joinOf(e)?.head ?? null) },
      { key: 'from_place', kind: 'text', means: 'For a move: where the cattle came from.', get: e => (isMove(e) ? placeName(P(e).from_place_id) : null) },
      { key: 'from_place_id', kind: 'text', means: "Dryline's id for that place. Matches place_id in places.csv.", get: e => (isMove(e) && placeName(P(e).from_place_id) ? str(P(e).from_place_id) : null) },
      ...placeCols(anyPlace, 'For a move: where the cattle went. Otherwise where it happened.'),
      { key: 'counted', kind: 'number', means: 'Head counted, at a gate or a chute. Unit: head.', get: e => (e.type === 'cattle_counted' || e.type === GROUP_ACTION_TYPE ? num(P(e).counted) : null) },
      { key: 'expected', kind: 'number', means: 'For a count, or calves counted: the head the bunch was carrying at the time. Unit: head.', get: e => (e.type === 'cattle_counted' || isTally(e) ? num(P(e).expected) : null) },
      ...tallyCols,
      { key: 'head_before', kind: 'number', means: "The bunch's head before a head count was set, or before a split or working. Unit: head.", get: e => (e.type === 'head_count_set' ? num(P(e).head_before) : e.type === GROUP_ACTION_TYPE ? num(P(e).source_head_before) : null) },
      { key: 'head_after', kind: 'number', means: "The bunch's head after. Unit: head.", get: e => (e.type === 'head_count_set' ? num(P(e).head_after) : e.type === GROUP_ACTION_TYPE ? num(P(e).source_head_after) : null) },
      { key: 'went_to', kind: 'text', means: 'For a split or a working: how many head went to which bunch.', get: e => (e.type === GROUP_ACTION_TYPE ? wentTo(e) : null) },
      { key: 'stayed', kind: 'number', means: 'For a split or a working: head that stayed in the bunch. Unit: head.', get: e => (e.type === GROUP_ACTION_TYPE ? num(P(e).stayed) : null) },
      ...joinCols,
      { key: 'bred', kind: 'number', means: 'For a preg check: head called bred. Unit: head.', get: e => (e.type === GROUP_ACTION_TYPE ? num(P(e).bred) : null) },
      { key: 'open', kind: 'number', means: 'For a preg check: head called open. Unit: head.', get: e => (e.type === GROUP_ACTION_TYPE ? num(P(e).open) : null) },
      { key: 'what', kind: 'text', means: 'For cattle worked: what was done, in the words typed.', get: e => (e.type === 'cattle_worked' ? str(P(e).what) : null) },
      { key: 'why', kind: 'text', means: 'For a head count set: why, as Dryline wrote it down. created means the bunch was made; backfill means the head was carried over from before bunches were kept this way.', get: e => (e.type === 'head_count_set' ? str(P(e).reason) : null) },
      ...marks,
    ],
  }

  // ── water.csv · rain.csv · notes.csv ──
  const water: Sheet<E> = {
    name: 'water.csv',
    about: 'Water checks, one row each.',
    rows: events.filter(e => e.type === 'water_check'),
    columns: [
      ...lead,
      ...placeCols(e => P(e).place_id, 'The place that was checked.'),
      { key: 'water', kind: 'text', means: 'What the water was: OK, Low, Dry or Frozen.', get: e => (isWaterState(P(e).state) ? WATER_WORDS[P(e).state as keyof typeof WATER_WORDS] : str(P(e).state)) },
      { key: 'note', kind: 'text', means: "The person's own words, where they typed any.", get: noteOf },
      ...marks,
    ],
  }
  const rain: Sheet<E> = {
    name: 'rain.csv',
    about: 'Rain readings. Each reading is its own row. Nothing is added up.',
    rows: events.filter(e => e.type === 'rain'),
    columns: [
      ...lead,
      ...placeCols(e => P(e).place_id, 'The place the gauge is at.'),
      { key: 'inches', kind: 'number', means: 'What the gauge read. Unit: inches.', get: e => num(P(e).inches) },
      ...marks,
    ],
  }
  const notes: Sheet<E> = {
    name: 'notes.csv',
    about: 'Notes, one row each.',
    rows: events.filter(e => e.type === 'note'),
    columns: [
      ...lead,
      { key: 'note', kind: 'text', means: 'The note, in the words typed.', get: noteOf },
      ...bunchCols(e => P(e).herd_lot_id, 'The bunch the note is about, if one was picked.'),
      ...placeCols(e => P(e).place_id, 'The place the note is about, if one was picked.'),
      ...marks,
    ],
  }

  // ── cattle.csv · places.csv · people.csv ──
  const standing = (r: { retired_at: string | null; deleted_at: string | null }) => (r.deleted_at ? 'deleted' : r.retired_at ? 'no longer on the ranch' : 'on the ranch')
  const byMade = <T extends { created_at: string | null; id: string }>(rows: T[]) => [...rows].sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? '') || a.id.localeCompare(b.id))
  const cattle: Sheet<CopyLot> = {
    name: 'cattle.csv',
    about: 'Bunches, one row each, as they stand today.',
    rows: byMade(input.lots),
    columns: [
      { key: 'bunch_id', kind: 'text', means: "Dryline's id for the bunch.", get: l => l.id },
      { key: 'bunch', kind: 'text', means: "The bunch's name. A bunch with no name is called by its class.", get: l => l.name?.trim() || classWords(l.class) },
      { key: 'class', kind: 'text', means: 'What they are: Cows, Steers, Heifers, Pairs and so on.', get: l => classWords(l.class) },
      { key: 'head_now', kind: 'number', means: 'Head in the bunch today. Dryline keeps this from the head counts and workings in cattle-moves.csv. Unit: head.', get: l => l.head_count },
      { key: 'place', kind: 'text', means: 'Where the bunch is now, by name.', get: l => placeName(l.place_id) },
      { key: 'place_id', kind: 'text', means: "Dryline's id for that place. Matches place_id in places.csv.", get: l => (placeName(l.place_id) ? l.place_id : null) },
      { key: 'purpose', kind: 'text', means: 'What the bunch is for, if that was set.', get: l => (isLotPurpose(l.purpose) ? LOT_PURPOSE_LABELS[l.purpose] : l.purpose) },
      { key: 'average_weight', kind: 'number', means: 'Average weight per head, if one was entered. The weight_unit column says the unit.', get: l => l.avg_weight },
      { key: 'weight_unit', kind: 'text', means: 'The unit of average_weight: lb or cwt.', get: l => (l.avg_weight == null ? null : l.weight_unit) },
      { key: 'made_day', kind: 'day', means: 'The day the bunch was made in Dryline (Mountain time).', get: l => dayOf(l.created_at) },
      { key: 'changed_day', kind: 'day', means: 'The day the bunch was last changed (Mountain time).', get: l => dayOf(l.updated_at) },
      { key: 'state', kind: 'text', means: 'on the ranch, no longer on the ranch, or deleted.', get: standing },
      { key: 'left_day', kind: 'day', means: 'The day it was marked no longer on the ranch.', get: l => dayOf(l.retired_at) },
      { key: 'deleted_day', kind: 'day', means: 'The day it was deleted. Empty if it was not deleted.', get: l => dayOf(l.deleted_at) },
    ],
  }
  const hasBoundary = (p: CopyPlace) => !!p.geometry && typeof p.geometry === 'object'
  const placeSheet: Sheet<CopyPlace> = {
    name: 'places.csv',
    about: 'Places: pastures, fields, stackyards, stacks, water and the rest, one row each.',
    rows: byMade(input.places),
    columns: [
      { key: 'place_id', kind: 'text', means: "Dryline's id for the place.", get: p => p.id },
      { key: 'place', kind: 'text', means: "The place's name.", get: p => p.name },
      { key: 'kind', kind: 'text', means: 'What kind of place: Pasture, Field, Stackyard, Stack, Gate, Yard, Tank and so on.', get: p => kindLabel(p.kind) },
      { key: 'acres', kind: 'number', means: 'Acres, if known. Unit: acres.', get: p => p.acres },
      { key: 'inside', kind: 'text', means: 'The place this one sits inside, by name.', get: p => placeName(p.parent_id) },
      { key: 'inside_id', kind: 'text', means: "Dryline's id for the place it sits inside.", get: p => (placeName(p.parent_id) ? p.parent_id : null) },
      { key: 'boundary', kind: 'text', means: 'yes if a boundary or a point is drawn for it. The drawing itself is in places.geojson.', get: p => yes(hasBoundary(p)) },
      { key: 'made_day', kind: 'day', means: 'The day the place was made in Dryline (Mountain time).', get: p => dayOf(p.created_at) },
      { key: 'changed_day', kind: 'day', means: 'The day the place was last changed (Mountain time).', get: p => dayOf(p.updated_at) },
      { key: 'state', kind: 'text', means: 'on the ranch, no longer on the ranch, or deleted.', get: standing },
      { key: 'left_day', kind: 'day', means: 'The day it was marked no longer on the ranch.', get: p => dayOf(p.retired_at) },
      { key: 'deleted_day', kind: 'day', means: 'The day it was deleted. Empty if it was not deleted.', get: p => dayOf(p.deleted_at) },
    ],
  }
  const memberOf = new Map(members.map(m => [m.user_id, m]))
  const people: Sheet<string> = {
    name: 'people.csv',
    about: 'Who is on the crew, and anyone no longer on it who made an entry. Names only.',
    rows: everyone,
    columns: [
      { key: 'person', kind: 'text', means: 'The name set in Dryline. Someone with no name set is written Person 1, Person 2 and so on.', get: id => personName.get(id) },
      { key: 'role', kind: 'text', means: 'Owner or Member.', get: id => { const m = memberOf.get(id); return m ? (m.role === 'owner' ? 'Owner' : 'Member') : null } },
      { key: 'joined_day', kind: 'day', means: 'The day they joined the ranch in Dryline (Mountain time).', get: id => dayOf(memberOf.get(id)?.created_at) },
      { key: 'on_crew', kind: 'text', means: 'yes if they are on the crew today. no if they made entries and are no longer on it.', get: id => yes(memberOf.has(id)) },
    ],
  }

  // ── places.geojson: the drawings, only if any are drawn ──
  const drawn = byMade(input.places).filter(hasBoundary)
  const geojson = drawn.length
    ? JSON.stringify({
        type: 'FeatureCollection',
        features: drawn.map(p => ({ type: 'Feature', properties: { place_id: p.id, place: p.name, kind: kindLabel(p.kind), acres: p.acres ?? null, state: standing(p) }, geometry: p.geometry })),
      }, null, 2) + '\n'
    : null

  // One list, so the files and the page that explains them cannot drift apart.
  const sheets = [record, hay, cattle, moves, placeSheet, water, rain, notes, people] as Sheet<unknown>[]
  const rows: Record<string, number> = {}
  for (const s of sheets) rows[s.name] = s.rows.length
  if (geojson) rows['places.geojson'] = drawn.length

  const fileName = copyFileName(ranchName, madeAt)
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const pad = Math.max(...sheets.flatMap(s => s.columns.map(c => c.key.length))) + 2
  const L: string[] = []
  L.push('DRYLINE: A COPY OF YOUR RECORDS', '')
  L.push(`Ranch: ${ranchName}`)
  L.push(`Made:  ${dayKey(madeAt.getTime())} at ${timeOf(madeAt.toISOString())} Mountain time (${utcOf(madeAt.toISOString())})`)
  L.push(`File:  ${fileName}`, '')
  L.push('WHAT THIS IS', '')
  L.push('Everything your ranch has put into Dryline, in plain files. Any .csv file opens in Excel, Numbers or Google Sheets.')
  L.push("This is the record as it was entered. It is not Dryline's arithmetic: there are no totals, no hay on hand, no run-out day and no prices in it.", '')
  L.push('HOW TO READ IT', '')
  L.push("- Times are the ranch's own time (Mountain). The same moment in UTC is in the column beside it, the one ending in _utc.")
  L.push('- Days are written year-month-day, like 2026-12-20.')
  L.push('- An empty cell means nobody entered that. It never means zero.')
  L.push('- A corrected record is still here. The old entry says no under counts, and its corrected_by_id holds the record_id of the entry that replaced it. The new entry holds the old one in corrects_id.')
  L.push('- A removed record is still here too. The removal is a row of its own that says yes under removed and holds the entry it cancels in corrects_id. Neither row counts.')
  L.push('- A deleted record says no under counts, and deleted_day and deleted_by say when and who. It is in this copy while Dryline still holds it: seven days in the trash, longer when a correction points at it. After that it is gone from Dryline and from later copies.')
  L.push('- To add anything up, use only the rows that say yes under counts.')
  L.push('- Every row in hay.csv, cattle-moves.csv, water.csv, rain.csv and notes.csv is also a row in record.csv, with the same record_id. Do not add the files to each other.')
  L.push('- People are written by the name set in Dryline. No email address or phone number is in any file.')
  L.push('- Words a person typed that start with =, +, - or the at sign have one space put in front, so a spreadsheet reads them as words and not as a formula.', '')
  L.push('THE FILES', '')
  L.push('README.txt: this page.', '')
  for (const s of sheets) {
    L.push(`${s.name}: ${count(s.rows.length, 'row', 'rows')}. ${s.about}`)
    for (const c of s.columns) L.push(`  ${c.key.padEnd(pad)}${c.means}`)
    L.push('')
  }
  if (geojson) {
    L.push(`places.geojson: ${count(drawn.length, 'place', 'places')}. The boundaries and points drawn for your places, for a mapping program. Each one carries place_id, place, kind, acres and state, the same as in places.csv.`, '')
  } else {
    L.push('No boundaries are drawn for your places yet, so this copy has no map file.', '')
  }
  L.push('NOT IN THIS COPY', '')
  L.push('- Who opened the app and when.')
  L.push('- Messages sent with Tell PK.')
  L.push('- Sign-in details, email addresses and phone numbers.')
  L.push('- Invitations: the links and the codes.')
  L.push('- Anything Dryline worked out and the ranch did not put in: run-out days, hay on hand, market prices and herd value, weather, drought, and program estimates.')
  L.push('- What a machine sent by itself: baler and tractor tracks and the bales a machine counted.')
  L.push('- Photos. Dryline keeps no photos with ranch records.')
  L.push("- Any other ranch's records.", '')

  const files: CopyFile[] = [{ name: 'README.txt', text: L.join('\r\n') }]
  for (const s of sheets) files.push({ name: s.name, text: toCsv(s) })
  if (geojson) files.push({ name: 'places.geojson', text: geojson })
  return { fileName, files, rows }
}
