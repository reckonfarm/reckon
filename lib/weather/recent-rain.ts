import 'server-only'
import { heldRead } from '@/lib/held'

// ─── Rain lately, for a county (Block 51) ─────────────────────────────────────
// The morning page's two rain numbers: the last reported day and the last
// seven. One ACIS GridData call for the county centre on the PRISM daily grid
// — the same grid the county rainfall panel falls back to — and a quarter of a
// second where the year-to-date panel's station search can take nine.
//
// A PRISM day is the 24 hours ending at 12:00 UTC (5 AM Mountain), and the
// newest day arrives the following morning. So "24 hr" is the last REPORTED
// day, and both numbers carry the day they run through; nothing here claims to
// be rain up to this minute.
//
// Honest failure: any miss (timeout, non-200, no reported day) is null, and a
// seven-day total with a missing day in it is not offered as seven days.

export interface RecentRain {
  /** Inches on the last reported day. */
  last24: number
  /** Inches over the seven days ending on that day; null when any of the seven is missing. */
  last7: number | null
  /** 'YYYY-MM-DD' — the day both numbers run through. */
  through: string
}

const ACIS_GRID = 'https://data.rcc-acis.org/GridData'
const UA = 'Dryline/1.0 (ranch drought monitor; opensource)'
const TIMEOUT_MS = 2_500
const iso = (d: Date) => d.toISOString().slice(0, 10)

async function read(lat: number, lon: number): Promise<RecentRain> {
  const end = new Date(), start = new Date(end.getTime() - 10 * 86_400_000)
  const res = await fetch(ACIS_GRID, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
    body: JSON.stringify({ loc: `${lon},${lat}`, grid: '21', sdate: iso(start), edate: iso(end), elems: [{ name: 'pcpn', interval: 'dly' }], output: 'json' }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`ACIS ${res.status}`)
  const rows = ((await res.json()) as { data?: [string, number | string][] }).data ?? []
  const days = rows.map(([date, v]) => ({ date, inches: typeof v === 'number' && v >= 0 ? v : null }))
  let last = days.length - 1
  while (last >= 0 && days[last].inches == null) last -= 1
  if (last < 0) throw new Error('ACIS: no reported day')
  const week = days.slice(Math.max(0, last - 6), last + 1)
  const whole = week.length === 7 && week.every(d => d.inches != null)
  return {
    last24: days[last].inches!,
    last7: whole ? Math.round(week.reduce((s, d) => s + d.inches!, 0) * 100) / 100 : null,
    through: days[last].date,
  }
}

// A held read (lib/held.ts): a good answer is served three hours (the grid
// changes once a day, in the morning) while a fresh one is read behind it; a
// failure is never kept, and a copy stands at most a day and a half — "24 hr"
// beside a day last week is not a number to show.
export async function getRecentRain(fips: string, lat: number | null, lon: number | null): Promise<RecentRain | null> {
  if (lat == null || lon == null) return null
  return (await heldRead({ source: 'rain', key: fips, hold: 10_800, keep: 129_600 }, () => read(lat, lon)))?.value ?? null
}
