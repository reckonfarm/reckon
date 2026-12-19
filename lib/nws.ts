import 'server-only'
import { timeoutSignal } from './external-fetch'
import { heldRead } from './held'

// ─── Held and really refreshed (Block 54c, ruling 3) ─────────────────────────
// These reads used to hold themselves with fetch's `revalidate`. Every Weather
// surface reads them inside a section that streams after the page's shell, so
// the refresh Next starts behind a stale copy was never kept alive (the fault
// Block 54b found on the morning page): a quiet county's forecast, and its
// ALERTS, could sit for days. Each is now a held read (lib/held.ts) — the copy
// in the Runtime Cache, the refresh finished after the response — over a read
// that asks NWS itself, every time.
//
//   forecast, hourly   an hour (NWS updates about hourly); no copy past a day
//   alerts             ten minutes; no copy past an hour — an old warning is worse than none
//
// The point→office lookup keeps fetch's week-long hold: it does not change, so
// a copy whose refresh is lost is still the right answer.
const at = (lat: number, lon: number) => `${lat.toFixed(4)},${lon.toFixed(4)}`
async function held<T>(source: string, lat: number, lon: number, hold: number, keep: number, read: () => Promise<T | null>): Promise<T | null> {
  const copy = await heldRead<T>({ source, key: at(lat, lon), hold, keep }, async () => {
    const v = await read()
    if (v == null) throw new Error('NWS did not answer')   // a failed read is never kept
    return v
  })
  return copy?.value ?? null
}
export const getActiveAlerts = (lat: number, lon: number) => held('nws-alerts', lat, lon, 600, 3_600, () => readActiveAlerts(lat, lon))
// Block 64: the forecast carries when OUR copy was read, so a page can say how old it is. A copy can
// stand up to a day when NWS stops answering; NWS's own "updated" stamp does not say that in words.
export const FORECAST_HOLD_S = 3_600
export async function getLocalForecast(lat: number, lon: number): Promise<LocalForecast | null> {
  const copy = await heldRead<LocalForecast>({ source: 'nws-forecast', key: at(lat, lon), hold: FORECAST_HOLD_S, keep: 86_400 }, async () => {
    const v = await readLocalForecast(lat, lon)
    if (v == null) throw new Error('NWS did not answer')   // a failed read is never kept
    return v
  })
  return copy ? { ...copy.value, readAt: copy.readAt } : null
}
export const getHourlyForecast = (lat: number, lon: number) => held('nws-hourly', lat, lon, 3_600, 86_400, () => readHourlyForecast(lat, lon))

export interface NWSPeriod {
  name: string
  isDaytime: boolean
  temperature: number
  temperatureUnit: string
  shortForecast: string
  detailedForecast: string
  startTime: string
  endTime: string
  // Parsed for the 7-day county forecast card. The NWS /forecast response carries
  // these per period, but they used to be dropped — precipProbability is the field a
  // rancher reads first, so it's the must-have; wind is cheap context for spraying.
  precipProbability: number | null   // probabilityOfPrecipitation.value (%), null when absent
  windSpeed: string                  // e.g. "10 mph" (NWS returns it as a string)
  windDirection: string              // e.g. "NW"
}

// Block 44: one hour of NWS's hourly forecast — wind by hour is what a spraying day needs.
export interface NWSHour {
  startTime: string
  endTime: string
  temperature: number
  windSpeed: string
  windDirection: string
  precipProbability: number | null
  shortForecast: string
}

export interface LocalForecast {
  generatedAt: string
  updateTime: string
  periods: NWSPeriod[]
  lat: number
  lon: number
  forecastUrl: string
  /** ISO — when the copy on screen was read from NWS (Block 64). Absent on a read made just now. */
  readAt?: string
}

const UA = 'Dryline/1.0 (ranch drought monitor; opensource)'

// NWS raw forecast period (api.weather.gov /forecast). probabilityOfPrecipitation is
// an object with a nullable numeric value; wind comes back as strings.
interface RawPeriod {
  name?: string
  isDaytime?: boolean
  temperature?: number
  temperatureUnit?: string
  shortForecast?: string
  detailedForecast?: string
  startTime?: string
  endTime?: string
  probabilityOfPrecipitation?: { value?: number | null }
  windSpeed?: string
  windDirection?: string
}

// ─── Active warnings for a point (Block 7, Part 2) ────────────────────────────
// The first thing on Weather when one is in force; nothing at all when none is.
// Same honesty as the forecast: a fetch failure is null (the page says nothing
// rather than "no warnings"); an empty list is an empty list.
export interface ActiveAlert {
  id: string
  event: string          // "Red Flag Warning"
  headline: string | null
  severity: string | null
  urgency: string | null
  onset: string | null
  expires: string | null
  /** When the HAZARD ends. NWS's `expires` is when this bulletin expires and is
   *  reissued, which can be hours earlier — the audit saw "until Sep 13, 3:00
   *  PM" above prose saying "until September 14 at 12:00AM". This is the one
   *  a person means by "until". Null when NWS does not give it. */
  ends: string | null
  description: string | null
  instruction: string | null
  senderName: string | null
}
/**
 * The NWS forecast grid cell a point falls in — "BYZ/104,131" (Block 74, ruling 2).
 * Two points in one cell get the same forecast, so a caller holding both asks
 * for one of them and never fetches twice. The same week-held point lookup the
 * forecast read makes; null when NWS does not answer, which a caller reads as
 * "not known to be the same".
 */
export async function forecastCell(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { 'User-Agent': UA }, signal: timeoutSignal(), next: { revalidate: 604800 } })
    if (!res.ok) return null
    const p = ((await res.json()) as { properties?: { gridId?: string; gridX?: number; gridY?: number } }).properties
    return p?.gridId && typeof p.gridX === 'number' && typeof p.gridY === 'number' ? `${p.gridId}/${p.gridX},${p.gridY}` : null
  } catch { return null }
}

/** Asks NWS now. Pages call getActiveAlerts. */
export async function readActiveAlerts(lat: number, lon: number): Promise<ActiveAlert[] | null> {
  try {
    const res = await fetch(`https://api.weather.gov/alerts/active?point=${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { 'User-Agent': UA }, signal: timeoutSignal(), cache: 'no-store' })
    if (!res.ok) return null
    const json = await res.json() as { features?: { id?: string; properties?: Record<string, unknown> }[] }
    const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
    return (json.features ?? []).map(f => {
      const p = f.properties ?? {}
      return { id: String(f.id ?? p.id ?? ''), event: str(p.event) ?? 'Weather alert', headline: str(p.headline), severity: str(p.severity), urgency: str(p.urgency), onset: str(p.onset), expires: str(p.expires), ends: str(p.ends), description: str(p.description), instruction: str(p.instruction), senderName: str(p.senderName) }
    }).filter(a => a.id)
  } catch { return null }
}

/** Asks NWS now. Pages call getLocalForecast; the morning page holds this itself, ten minutes by county. */
export async function readLocalForecast(lat: number, lon: number): Promise<LocalForecast | null> {
  try {
    // The point→office lookup is effectively static for a given county centroid, so
    // cache it a week. timeoutSignal() turns a hung NWS host into a catchable reject
    // (the lib already degrades a failure to null; this just stops it blocking render).
    const pointsRes = await fetch(
      `https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`,
      { headers: { 'User-Agent': UA }, signal: timeoutSignal(), next: { revalidate: 604800 } },
    )
    if (!pointsRes.ok) return null

    const pointsJson = await pointsRes.json() as {
      properties?: { forecast?: string }
    }
    const forecastUrl = pointsJson?.properties?.forecast
    if (!forecastUrl) return null

    const forecastRes = await fetch(forecastUrl, {
      headers: { 'User-Agent': UA },
      signal: timeoutSignal(),
      cache: 'no-store',
    })
    if (!forecastRes.ok) return null

    const forecastJson = await forecastRes.json() as {
      properties?: {
        generatedAt?: string
        updateTime?: string
        periods?: RawPeriod[]
      }
    }
    const props = forecastJson?.properties
    if (!props) return null

    const periods: NWSPeriod[] = (props.periods ?? []).slice(0, 14).map(p => ({
      name:              p.name ?? '',
      isDaytime:         p.isDaytime ?? true,
      temperature:       p.temperature ?? 0,
      temperatureUnit:   p.temperatureUnit ?? 'F',
      shortForecast:     p.shortForecast ?? '',
      detailedForecast:  p.detailedForecast ?? '',
      startTime:         p.startTime ?? '',
      endTime:           p.endTime ?? '',
      precipProbability: p.probabilityOfPrecipitation?.value ?? null,
      windSpeed:         p.windSpeed ?? '',
      windDirection:     p.windDirection ?? '',
    }))

    return {
      generatedAt: props.generatedAt ?? '',
      updateTime: props.updateTime ?? '',
      periods,
      lat,
      lon,
      forecastUrl,
    }
  } catch {
    return null
  }
}


// Block 44: the hourly forecast for the same point (NWS forecastHourly), the
// next 24 hours. Same office lookup, same honest null on any failure.
/** Asks NWS now. Pages call getHourlyForecast. */
export async function readHourlyForecast(lat: number, lon: number): Promise<NWSHour[] | null> {
  try {
    const pointsRes = await fetch(`https://api.weather.gov/points/${lat.toFixed(4)},${lon.toFixed(4)}`, { headers: { 'User-Agent': UA }, signal: timeoutSignal(), next: { revalidate: 604800 } })
    if (!pointsRes.ok) return null
    const pointsJson = await pointsRes.json() as { properties?: { forecastHourly?: string } }
    const url = pointsJson?.properties?.forecastHourly
    if (!url) return null
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: timeoutSignal(), cache: 'no-store' })
    if (!res.ok) return null
    const json = await res.json() as { properties?: { periods?: RawPeriod[] } }
    return (json?.properties?.periods ?? []).slice(0, 24).map(p => ({
      startTime: p.startTime ?? '', endTime: p.endTime ?? '', temperature: p.temperature ?? 0,
      windSpeed: p.windSpeed ?? '', windDirection: p.windDirection ?? '',
      precipProbability: typeof p.probabilityOfPrecipitation?.value === 'number' ? p.probabilityOfPrecipitation.value : null,
      shortForecast: p.shortForecast ?? '',
    }))
  } catch { return null }
}
