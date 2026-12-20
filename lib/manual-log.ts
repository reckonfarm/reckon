// Manual event logging — the operator's own entries in the ranch ledger.
// Shared between POST /api/log (validation) and the /home UI (labels).
//
// A manual event is an ordinary `events` row: device_id null (no emitter),
// dedup_key null (two honest same-minute entries must both store), lat/lng
// null (no fix), type one of the five below. Everything type-specific lives in
// payload, which always carries source:'manual' so readers can find these
// rows without a schema change.

import { isWorking, type Working } from './cattle/counts'

export const MANUAL_EVENT_TYPES = [
  'rain',
  'hay_fed',
  'bales_stacked',
  'cattle_moved',
  'cattle_worked',
  'hay_inventory',
  'cattle_counted',
  // Block 30: a sighting — the bunch was SEEN at a place, by whom, when. Never a move.
  'bunch_seen',
  // Block 60: a line in the notebook — words, and nothing they could move.
  'note',
  // Block 60: the water at one place — OK, low, dry or frozen. A tank sensor
  // writes this same type later: place, state, and its own source.
  'water_check',
  // Block 66: a bunch's usual feeding did not happen that day. It carries the
  // bunch; the hay ledger reads that day as zero for it (lib/hay/usual).
  'feed_skipped',
  // Block 68: the calf tally — heifer and steer calves counted at a working,
  // against the cows. It carries the bunch and NEVER changes its head.
  'calves_counted',
] as const
export type ManualEventType = (typeof MANUAL_EVENT_TYPES)[number]

export function isManualEventType(v: unknown): v is ManualEventType {
  return typeof v === 'string' && (MANUAL_EVENT_TYPES as readonly string[]).includes(v)
}

export const MANUAL_EVENT_LABELS: Record<ManualEventType, string> = {
  rain: 'Rain',
  hay_fed: 'Hay fed',
  bales_stacked: 'Bales stacked',
  cattle_moved: 'Cattle moved',
  cattle_worked: 'Cattle worked',
  hay_inventory: 'Bales on hand',
  cattle_counted: 'Cattle counted',
  bunch_seen: 'Seen',
  note: 'Note',
  water_check: 'Water',
  feed_skipped: 'Skipped feeding',
  calves_counted: 'Calves counted',
}

export const MANUAL_SCHEMA_VERSION = 1

// ─── Block 60: water ──────────────────────────────────────────────────────────
// The four answers, in the order a person reads a tank. Anything but OK stays
// on Today until someone records OK at that place (lib/water.ts reads it).
export const WATER_STATES = ['ok', 'low', 'dry', 'frozen'] as const
export type WaterState = (typeof WATER_STATES)[number]
export const WATER_WORDS: Record<WaterState, string> = { ok: 'OK', low: 'Low', dry: 'Dry', frozen: 'Frozen' }
export function isWaterState(v: unknown): v is WaterState {
  return typeof v === 'string' && (WATER_STATES as readonly string[]).includes(v)
}
/** "Water dry" · "Water OK" — the one wording a water check is named with, everywhere. */
export const waterLine = (state: unknown) => `Water ${isWaterState(state) ? (state === 'ok' ? 'OK' : state) : 'checked'}`

// Sane ceilings. A typo'd 34000 bounces with a message, not a silent ledger
// row that skews every total downstream. Mirrors the 039 actuals bounds.
export const LIMITS = {
  inches: { min: 0, max: 30 },      // 0 is honest ("checked the gauge, dry")
  bales:  { min: 1, max: 10000 },
  count:  { min: 1, max: 10000 },
  head:   { min: 1, max: 20000 },
  what:   { maxLen: 80 },
  note:   { maxLen: 200 },
  waterNote: { maxLen: 80 },
  onHand: { min: 0, max: 100000 }, // 0 is honest ("stack's empty")
  counted: { min: 0, max: 20000 }, // 0 is honest ("counted the pen, nobody in it")
  calves:  { min: 0, max: 20000 }, // 0 is honest ("no steer calves in this bunch") — but it must be typed
} as const

export type ManualPayload = {
  source: 'manual'
  schema_version: number
  place_id: string | null
} & (
  | { inches: number }
  | { bales: number; herd_lot_id: string | null; note?: string; stock_place_id?: string | null }
  | { count: number }
  | { head: number; from_place_id: string | null; to_place_id: string | null }
  | { head: number; what: string }
  | { bales: number; as_of: string }
  // Block 14: a count of a bunch. `expected` is what the bunch said at the
  // time (the route fills it from the row; a correction keeps the original's).
  // A count NEVER changes the bunch's head count — nothing reads this type
  // for that; "Change bunch to N?" is a separate head_count_set.
  | { counted: number; expected: number | null; herd_lot_id: string }
  // Block 30: a sighting — which bunch was SEEN at place_id. Never a move.
  | { herd_lot_id: string }
  // Block 66: a skipped feeding — the bunch whose usual did not happen (null: the usual with no bunch).
  | { herd_lot_id: string | null }
  // Block 60: a note — the words, and a bunch only if one was picked.
  | { note: string; herd_lot_id: string | null }
  // Block 60: a water check — place_id is required; a short note is optional.
  | { state: WaterState; note?: string }
  // Block 68: a calf tally. `cows` is null when the cows were not counted;
  // `expected` is what the bunch held when it landed (the route fills it).
  | { herd_lot_id: string; working: Working; cows: number | null; heifer_calves: number; steer_calves: number; expected: number | null }
)

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// uuid | null. Undefined and empty string read as null — a blank place is a
// valid answer everywhere; a log never blocks on choosing one.
function optionalUuid(v: unknown, name: string): string | null {
  if (v == null || v === '') return null
  if (typeof v === 'string' && UUID_RE.test(v)) return v
  throw new ValidationError(`${name} must be a uuid or null`)
}

function boundedNumber(v: unknown, name: string, min: number, max: number, integer: boolean): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new ValidationError(`${name} must be a number`)
  }
  if (integer && !Number.isInteger(v)) throw new ValidationError(`${name} must be a whole number`)
  if (v < min || v > max) throw new ValidationError(`${name} must be ${min}–${max}`)
  return v
}

export class ValidationError extends Error {}

// Block 68: the calf tally's refusals — said by the sheet first (a corral has
// no signal to wait on) and by the route in the same words.
export const TALLY_NEEDS_BUNCH = 'Pick the bunch the calves are in.'
export const TALLY_NEEDS_WORKING = 'Tap Branding, Preconditioning or Other.'
export const tallyNeeds = (which: 'heifer' | 'steer') => `Type the ${which} calves. Type 0 if there were none.`

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

// 'YYYY-MM-DD' ranch day. Not in the future (a count is of a stack that
// exists), not before 2000.
function ranchDay(v: unknown, name: string): string {
  if (typeof v !== 'string' || !DAY_RE.test(v)) throw new ValidationError(`${name} must be a date (YYYY-MM-DD)`)
  const d = new Date(`${v}T12:00:00Z`)
  if (Number.isNaN(d.getTime())) throw new ValidationError(`${name} must be a real date`)
  if (d.getTime() > Date.now() + 36 * 3600 * 1000) throw new ValidationError(`${name} is in the future`)
  if (d.getUTCFullYear() < 2000) throw new ValidationError(`${name} is too far in the past`)
  return v
}

// Body → validated payload for one type. Throws ValidationError with a
// plain-language message the route returns as a 400.
export function buildManualPayload(type: ManualEventType, body: Record<string, unknown>): ManualPayload {
  const base = {
    source: 'manual' as const,
    schema_version: MANUAL_SCHEMA_VERSION,
    place_id: optionalUuid(body.place_id, 'place_id'),
  }
  switch (type) {
    case 'rain': {
      const inches = boundedNumber(body.inches, 'inches', LIMITS.inches.min, LIMITS.inches.max, false)
      return { ...base, inches: Math.round(inches * 100) / 100 }
    }
    case 'hay_fed': {
      // Block 6A: a note and the stack the hay came from, both optional, behind "More".
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, LIMITS.note.maxLen) : ''
      const stock = optionalUuid(body.stock_place_id, 'stock_place_id')
      return {
        ...base,
        bales: boundedNumber(body.bales, 'bales', LIMITS.bales.min, LIMITS.bales.max, true),
        herd_lot_id: optionalUuid(body.herd_lot_id, 'herd_lot_id'),
        ...(note ? { note } : {}),
        ...(stock ? { stock_place_id: stock } : {}),
      }
    }
    case 'bales_stacked':
      return { ...base, count: boundedNumber(body.count, 'count', LIMITS.count.min, LIMITS.count.max, true) }
    case 'cattle_moved': {
      const to = optionalUuid(body.to_place_id, 'to_place_id')
      return {
        ...base,
        // Block 25: a move's place IS its destination. Derived here, so a
        // correction that changes To can never leave the old place behind.
        place_id: to,
        head: boundedNumber(body.head, 'head', LIMITS.head.min, LIMITS.head.max, true),
        from_place_id: optionalUuid(body.from_place_id, 'from_place_id'),
        to_place_id: to,
        // Which bunch moved. A NEW move must name one (the record route says
        // so); a move from before Block 25 may not, and stays correctable.
        herd_lot_id: optionalUuid(body.herd_lot_id, 'herd_lot_id'),
        // Block 25b: placed, not moved — kept through a correction, never invented by one.
        ...(body.placement === true ? { placement: true, ...(typeof body.placement_reason === 'string' ? { placement_reason: body.placement_reason.slice(0, 40) } : {}) } : {}),
      }
    }
    case 'cattle_worked': {
      const what = typeof body.what === 'string' ? body.what.trim().slice(0, LIMITS.what.maxLen) : ''
      if (!what) throw new ValidationError('what is required (e.g. "pregged", "vaccinated")')
      return {
        ...base,
        head: boundedNumber(body.head, 'head', LIMITS.head.min, LIMITS.head.max, true),
        what,
        herd_lot_id: optionalUuid(body.herd_lot_id, 'herd_lot_id'),   // 6G: which bunch was worked — optional
      }
    }
    case 'bunch_seen': {
      // Block 30: which bunch, and where. Both, or it says nothing.
      const lot = optionalUuid(body.herd_lot_id, 'herd_lot_id')
      if (!lot) throw new ValidationError('Pick the bunch you saw.')
      if (!base.place_id) throw new ValidationError('Say where you saw them.')
      return { ...base, herd_lot_id: lot }
    }
    // Block 60: a note is its words. No head, no bales, nothing a number reads.
    case 'note': {
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, LIMITS.note.maxLen) : ''
      if (!note) throw new ValidationError('Write the note first.')
      return { ...base, note, herd_lot_id: optionalUuid(body.herd_lot_id, 'herd_lot_id') }
    }
    // Block 60: water at ONE place. No bunch, no head count.
    case 'water_check': {
      if (!base.place_id) throw new ValidationError('Pick the place you checked.')
      if (!isWaterState(body.state)) throw new ValidationError('Tap OK, Low, Dry or Frozen.')
      const note = typeof body.note === 'string' ? body.note.trim().slice(0, LIMITS.waterNote.maxLen) : ''
      return { ...base, state: body.state, ...(note ? { note } : {}) }
    }
    case 'cattle_counted': {
      const lot = optionalUuid(body.herd_lot_id, 'herd_lot_id')
      if (!lot) throw new ValidationError('Pick the bunch you counted.')
      const expected = body.expected == null ? null : boundedNumber(body.expected, 'expected', 0, LIMITS.head.max, true)
      // Block 22 (ruling 6): a count taken at a gate can SAY what it means.
      // "set_head" is the person's decision that the gate beats the record,
      // made on the tally screen and carried here through the outbox so it
      // survives having no signal. Absent, the count changes nothing and the
      // answer offers "Change bunch to N?" as it always has.
      return {
        ...base,
        counted: boundedNumber(body.counted, 'counted', LIMITS.counted.min, LIMITS.counted.max, true),
        expected,
        herd_lot_id: lot,
        ...(body.set_head === true ? { set_head: true } : {}),
      }
    }
    // Block 68: the calf tally. Heifer and steer calves are both needed — a
    // blank is not a zero, so an absent number is refused here in the same
    // words the sheet uses. Cows are optional. Nothing here names a head count
    // to change: the tally moves no bunch.
    case 'calves_counted': {
      const lot = optionalUuid(body.herd_lot_id, 'herd_lot_id')
      if (!lot) throw new ValidationError(TALLY_NEEDS_BUNCH)
      if (!isWorking(body.working)) throw new ValidationError(TALLY_NEEDS_WORKING)
      if (body.heifer_calves == null || body.heifer_calves === '') throw new ValidationError(tallyNeeds('heifer'))
      if (body.steer_calves == null || body.steer_calves === '') throw new ValidationError(tallyNeeds('steer'))
      return {
        ...base,
        herd_lot_id: lot,
        working: body.working,
        cows: body.cows == null || body.cows === '' ? null : boundedNumber(body.cows, 'cows', LIMITS.counted.min, LIMITS.counted.max, true),
        heifer_calves: boundedNumber(body.heifer_calves, 'heifer calves', LIMITS.calves.min, LIMITS.calves.max, true),
        steer_calves: boundedNumber(body.steer_calves, 'steer calves', LIMITS.calves.min, LIMITS.calves.max, true),
        expected: body.expected == null ? null : boundedNumber(body.expected, 'expected', 0, LIMITS.head.max, true),
      }
    }
    // Block 66: the usual did not happen for this bunch on this day. No bales.
    case 'feed_skipped':
      return { ...base, herd_lot_id: optionalUuid(body.herd_lot_id, 'herd_lot_id') }
    // A counted baseline: "N bales on hand as of D". The hay ledger
    // (lib/hay/queries) takes the most recent count as the starting point
    // for hay on hand — the only way that number is ever computed.
    case 'hay_inventory':
      return {
        ...base,
        bales: boundedNumber(body.bales, 'bales', LIMITS.onHand.min, LIMITS.onHand.max, true),
        as_of: ranchDay(body.as_of, 'as_of'),
      }
  }
}

// Request ts → ISO string. Missing means now. Rejects unparseable, more than
// a day in the future, or older than the year 2000 (a wrong-century phone).
/**
 * Block 27: when the record was MADE on the phone. Same bounds as a work
 * time; absent (an old phone, a script) = now, which is arrival.
 */
export function parseCreatedAt(v: unknown): string {
  try { return parseEventTs(v) } catch (e) {
    if (e instanceof ValidationError) throw new ValidationError(e.message.replace(/^ts /, 'created_at '))
    throw e
  }
}

export function parseEventTs(v: unknown, fallback?: string): string {
  // Block 27: a record with no work time chosen happened when it was MADE —
  // the phone's moment, never the server's. Before this a feeding made at a
  // gate at 10:00 and sent at 16:00 said it happened at 16:00.
  if (v == null || v === '') return fallback ?? new Date().toISOString()
  if (typeof v !== 'string') throw new ValidationError('ts must be an ISO timestamp')
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) throw new ValidationError('ts must be an ISO timestamp')
  if (d.getTime() > Date.now() + 24 * 3600 * 1000) throw new ValidationError('ts is in the future')
  if (d.getFullYear() < 2000) throw new ValidationError('ts is too far in the past')
  return d.toISOString()
}
