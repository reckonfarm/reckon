import type { LocalForecast, NWSHour } from '@/lib/nws'
import { iconFor, type IconKind } from '@/lib/weather/icon'

// ─── The morning page's weather, read out of NWS (Block 51) ──────────────────
// Pure: the forecast and the hourly forecast in, the handful of numbers a
// person reads before going out. Every field is null when NWS did not give it —
// the page leaves a missing number out, it never prints a zero or a dash for it.
//
// "Now" is NWS's forecast for the hour we are in, not a station observation;
// it carries the hour it is for so the page can say so.

export interface MorningDay { key: string; label: string; high: number | null; low: number | null; icon: IconKind; sky: string }
export interface MorningWeatherRead {
  now: { temp: number; sky: string; wind: string | null; hour: string } | null
  high: number | null
  low: number | null
  days: MorningDay[]
}

// NWS stamps every period in the place's own clock ("2026-12-07T07:00:00-07:00"),
// so the day and the hour are read off the string — no timezone table needed.
const dayOf = (iso: string) => iso.slice(0, 10)
function hourOf(iso: string): string {
  const h = Number(iso.slice(11, 13))
  if (!Number.isFinite(h)) return ''
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`
}
const weekday = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
const windOf = (speed: string, dir: string) => { const s = speed.trim(); return s ? `${s}${dir ? ` ${dir}` : ''}` : null }

export function readMorningWeather(forecast: LocalForecast | null, hours: NWSHour[] | null, nowMs: number = Date.now()): MorningWeatherRead {
  const hour = (hours ?? []).find(h => Date.parse(h.endTime) > nowMs) ?? null
  const now = hour ? { temp: hour.temperature, sky: hour.shortForecast, wind: windOf(hour.windSpeed, hour.windDirection), hour: hourOf(hour.startTime) } : null

  const periods = forecast?.periods ?? []
  const today = periods[0] ? dayOf(periods[0].startTime) : null
  // Today's high only while today still has a daytime period; by evening the
  // forecast starts at "Tonight" and there is no high left to state.
  const high = periods.find(p => p.isDaytime && dayOf(p.startTime) === today)?.temperature ?? null
  const low = periods.find(p => !p.isDaytime)?.temperature ?? null

  const keys: string[] = []
  for (const p of periods) { const k = dayOf(p.startTime); if (k !== today && !keys.includes(k)) keys.push(k) }
  const days: MorningDay[] = keys.slice(0, 3).map(key => {
    const day = periods.find(p => p.isDaytime && dayOf(p.startTime) === key) ?? null
    const night = periods.find(p => !p.isDaytime && dayOf(p.startTime) === key) ?? null
    const sky = (day ?? night)?.shortForecast ?? ''
    return { key, label: weekday(key), high: day?.temperature ?? null, low: night?.temperature ?? null, icon: iconFor(sky), sky }
  }).filter(d => d.high != null || d.low != null)

  return { now, high, low, days }
}
