import 'server-only'
import { headers } from 'next/headers'
import type { NWSPeriod } from '@/lib/nws'
import { ranchDay } from '@/lib/weather/seasons'

// ─── What a check may push at "This week on my ground" (Block 64) ────────────
// OFF PRODUCTION ONLY, like the hold and the clock in lib/held.ts. A check may
// set the ranch's day (x-ranch-day: 2026-07-01) so a season can be seen out of
// its time of year, and may hand the section a fixed week of highs and lows
// (x-wx-week: "40/25,30/18,20/5,28/-3,41/22" — high/low per day, from the day
// in force) so the ice line can be read against known numbers. The section
// paints both on itself (data-day, data-week), so a check proves what it is
// reading before it reads it. Production ignores both headers.

const DAY = /^\d{4}-\d{2}-\d{2}$/
const WEEK = /^-?\d{1,3}\/-?\d{1,3}(,-?\d{1,3}\/-?\d{1,3}){0,6}$/

export async function pushedDay(): Promise<string | null> {
  if (process.env.VERCEL_ENV === 'production') return null
  try { const d = (await headers()).get('x-ranch-day') ?? ''; return DAY.test(d) && Number.isFinite(Date.parse(`${d}T12:00:00Z`)) ? d : null } catch { return null }
}

/** The ranch's own day, 'YYYY-MM-DD': the pushed one off production, else the day it is where the forecast is for. */
export async function ranchDayNow(stampedLocal: string | null | undefined, fallbackTz: string): Promise<string> {
  return (await pushedDay()) ?? ranchDay(Date.now(), stampedLocal, fallbackTz)
}

/** A fixed week as NWS periods: a day and the night after it, for each high/low given. */
export async function pushedWeek(firstDay: string): Promise<{ said: string; periods: NWSPeriod[] } | null> {
  if (process.env.VERCEL_ENV === 'production') return null
  let said = ''
  try { said = ((await headers()).get('x-wx-week') ?? '').replace(/\s+/g, '') } catch { return null }
  if (!WEEK.test(said)) return null
  const at = (i: number) => new Date(Date.parse(`${firstDay}T12:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10)
  const name = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
  const periods: NWSPeriod[] = []
  said.split(',').forEach((pair, i) => {
    const [high, low] = pair.split('/').map(Number)
    const base = { temperatureUnit: 'F', shortForecast: 'Sunny', detailedForecast: '', precipProbability: 0, windSpeed: '', windDirection: '' }
    periods.push({ ...base, name: name(at(i)), isDaytime: true, temperature: high, startTime: `${at(i)}T06:00:00-07:00`, endTime: `${at(i)}T18:00:00-07:00` })
    periods.push({ ...base, name: `${name(at(i))} Night`, isDaytime: false, temperature: low, shortForecast: 'Clear', startTime: `${at(i)}T18:00:00-07:00`, endTime: `${at(i + 1)}T06:00:00-07:00` })
  })
  return { said, periods }
}
