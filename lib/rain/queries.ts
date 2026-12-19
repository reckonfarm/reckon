import type { SupabaseClient } from '@supabase/supabase-js'
import { dayKey } from '@/lib/jobs/format'
import { effective } from '@/lib/ledger-effective'

// ─── Rain ledger — what the operator measured, by place ──────────────────────
//
// Typed function over a passed-in SupabaseClient (lib/hay/queries doctrine:
// user-scoped SSR client on pages → RLS exercised; empty on error, never
// throws). Pure derivation over manual rain events (payload->>source =
// 'manual', type 'rain', payload.inches). No table, no migration.
//
// These are GAUGE READINGS ON THE GROUND — a different kind of fact from the
// county percent-of-normal (a station or PRISM estimate, lib/precip-normal).
// Nothing here compares, subtracts, or normalizes against that series.
//
// Grouped by place (a "no place" group keeps readings logged without one) and,
// inside each place, by ranch month — so a monthly view is available later.
// The card uses year-to-date only today: the county series is YTD-only, and a
// monthly comparison would be inventing its other half.

export interface RainEntry {
  id: string
  ts: string
  inches: number
  place_id: string | null
  user_id: string | null         // who recorded it (Block 7: part of the answer, like the feeding handoff)
}

export interface RainTotal {
  inches: number
  entries: number
}

export interface PlaceRain {
  place_id: string | null        // null = logged without a place
  name: string | null            // resolved place name; null for the no-place group
  total: RainTotal               // every reading at this place
  first: string                  // ISO ts of the earliest reading
  last: string                   // ISO ts of the latest reading
  ytd: RainTotal & { year: string }   // readings whose ranch day falls in the current ranch year
  months: Record<string, RainTotal>   // 'YYYY-MM' ranch month → total (for a later monthly view)
  latest: RainEntry              // the newest reading at this place — the row's answer
  readings: RainEntry[]          // every reading, newest first — the row's history
}

export interface RainLedger {
  entries: RainEntry[]           // every reading, oldest first
  places: PlaceRain[]            // most YTD rain first; the no-place group last
  total: RainTotal
  ytd: RainTotal & { year: string }
}

const EMPTY: RainLedger = {
  entries: [],
  places: [],
  total: { inches: 0, entries: 0 },
  ytd: { inches: 0, entries: 0, year: '' },
}

interface EventRow {
  id: string
  ts: string
  payload: Record<string, unknown> | null
  user_id?: string | null
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

function toEntry(r: EventRow): RainEntry | null {
  const p = r.payload ?? {}
  if (p.source !== 'manual') return null
  const inches = num(p.inches)
  if (inches == null || inches < 0) return null
  return { id: r.id, ts: r.ts, inches, place_id: str(p.place_id), user_id: str(r.user_id) }
}

// Reads the rain lines (RLS-scoped by the caller's client), resolves place
// names in one lookup, and derives the ledger. `since` (ISO) trims the read;
// `now` fixes the ranch year (tests pass it; pages let it default).
export async function getRainLedger(
  supabase: SupabaseClient,
  opts: { since?: string; now?: number } = {},
): Promise<RainLedger> {
  try {
    let q = effective(supabase   // Block 5B: through the correction chain
      .from('events')
      .select('id, ts, payload, user_id')
      .eq('type', 'rain')
      .eq('payload->>source', 'manual'))
      .order('ts', { ascending: true })
    if (opts.since) q = q.gte('ts', opts.since)
    const { data, error } = await q
    if (error) return EMPTY
    const entries = ((data ?? []) as EventRow[]).map(toEntry).filter((e): e is RainEntry => e !== null)

    const ids = [...new Set(entries.map(e => e.place_id).filter((v): v is string => v !== null))]
    const names = new Map<string, string>()
    if (ids.length > 0) {
      const { data: places } = await supabase.from('places').select('id, name').in('id', ids)
      for (const p of places ?? []) names.set(p.id, p.name)
    }
    return summarizeRain(entries, names, opts.now)
  } catch {
    return EMPTY
  }
}

const round = (n: number) => Math.round(n * 100) / 100

// Pure: entries (any order) + place names → ledger. Exported so a harness can
// lock it without a database.
export function summarizeRain(
  input: RainEntry[],
  names: Map<string, string> = new Map(),
  nowMs: number = Date.now(),
): RainLedger {
  const entries = [...input].sort((a, b) => a.ts.localeCompare(b.ts))
  const year = dayKey(nowMs).slice(0, 4)
  if (entries.length === 0) return { ...EMPTY, ytd: { inches: 0, entries: 0, year } }

  const groups = new Map<string | null, RainEntry[]>()
  for (const e of entries) {
    const list = groups.get(e.place_id) ?? []
    list.push(e)
    groups.set(e.place_id, list)
  }

  const total = (rows: RainEntry[]): RainTotal => ({
    inches: round(rows.reduce((s, e) => s + e.inches, 0)),
    entries: rows.length,
  })

  const places: PlaceRain[] = []
  for (const [place_id, rows] of groups) {
    const months: Record<string, RainTotal> = {}
    for (const e of rows) {
      const m = dayKey(e.ts).slice(0, 7)
      const cur = months[m] ?? { inches: 0, entries: 0 }
      months[m] = { inches: round(cur.inches + e.inches), entries: cur.entries + 1 }
    }
    const ytdRows = rows.filter(e => dayKey(e.ts).startsWith(year))
    places.push({
      place_id,
      name: place_id ? names.get(place_id) ?? null : null,
      total: total(rows),
      first: rows[0].ts,
      last: rows[rows.length - 1].ts,
      ytd: { ...total(ytdRows), year },
      months,
      latest: rows[rows.length - 1],
      readings: [...rows].reverse(),
    })
  }
  // Most YTD rain first; the no-place group always last.
  places.sort((a, b) => {
    if (a.place_id === null) return 1
    if (b.place_id === null) return -1
    return b.ytd.inches - a.ytd.inches || b.total.inches - a.total.inches
  })

  const ytdRows = entries.filter(e => dayKey(e.ts).startsWith(year))
  return { entries, places, total: total(entries), ytd: { ...total(ytdRows), year } }
}

// ─── The ranch's one gauge (Block 74, ruling 1) ──────────────────────────────
// Rain is never added across gauges: three gauges at 0.30 are not 0.90. What
// the ranch holds against the county normal is ONE gauge — the place with the
// most readings this season, ties to the newest reading — and the line names
// it. Every other gauge stands beside it with its own number and the day it
// was last read. No total, no average. Readings given no place are not a
// gauge: they stay on their own row under Rain on my places.
export interface GaugeRead {
  placeId: string
  name: string
  inches: number     // this season, at this one gauge
  readings: number
  last: string       // ISO ts of its newest reading
}
export interface RanchGauges { main: GaugeRead; others: GaugeRead[]; year: string }

export function ranchGauges(ledger: RainLedger): RanchGauges | null {
  const gauges: GaugeRead[] = ledger.places
    .filter(p => p.place_id !== null && p.ytd.entries > 0)
    .map(p => ({ placeId: p.place_id as string, name: p.name?.trim() || 'A place', inches: p.ytd.inches, readings: p.ytd.entries, last: p.last }))
    .sort((a, b) => b.readings - a.readings || b.last.localeCompare(a.last))
  if (gauges.length === 0) return null
  return { main: gauges[0], others: gauges.slice(1), year: ledger.ytd.year }
}

/** "Sep 6" — the day a gauge was last read, on the ranch's own day. */
export const gaugeDay = (iso: string) => new Date(`${dayKey(iso)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
