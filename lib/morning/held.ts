import 'server-only'
import { unstable_cache } from 'next/cache'
import { createServiceClient } from '@/lib/supabase'
import { getLocalForecast, getHourlyForecast, type LocalForecast, type NWSHour } from '@/lib/nws'
import { getLocalAuctionRead, type LocalAuctionResult } from '@/lib/local-auction-service'
import { gatherNews } from '@/lib/news-read'
import { selectHeadlines, type NewsItem } from '@/lib/news-rank'

// ─── The morning page's public reads, held and shared (Block 51b, ruling 1) ──
// Block 51 read the forecast, the sale and the headlines on every request, and
// the signed-out page went from 0.4 s to about a second. None of the three
// changes minute to minute, so each is read once per county and the copy is
// shared by every visitor for a short while:
//
//   forecast (NWS, daily and hourly)   10 minutes, by county
//   the nearest barn's latest sale     30 minutes, by county
//   headlines                          10 minutes, by state (they vary by state, not county)
//   the county list                    a day (it does not change)
//
// The same pattern as the rain read (lib/weather/recent-rain.ts): Next's
// unstable_cache — this app does not run Cache Components — keyed by its
// arguments, with a revalidate. Past its time a copy is still served while a
// fresh one is read behind it, and a read that FAILS throws, so a failure is
// never kept and never replaces the last good copy: a source that is down
// leaves the page on what it last knew.
//
// Two rules that keep that honest:
//   · PUBLIC ONLY. The key is a county or a state. Nothing about a person or a
//     ranch goes in here; the signed-in place numbers are never held this way.
//   · EVERY COPY CARRIES WHEN IT WAS READ. The page keeps each number's own
//     as-of (the forecast hour, the sale date) and, once a copy is older than
//     it should ever be on a good day, says how old it is.

export interface Held<T> { value: T; /** ISO — when this copy was read from its source. */ readAt: string }

const FORECAST_S = 600, SALE_S = 1_800, NEWS_S = 600, COUNTIES_S = 86_400
const stamp = <T,>(value: T): Held<T> => ({ value, readAt: new Date().toISOString() })

/**
 * How old a held copy is, in words — or null while it is no older than it
 * would be on a good day (twice its hold: one hold, plus the refresh behind
 * it). Past that the source has been failing, and the page says so in minutes.
 */
export function heldAge(readAt: string, holdSeconds: number, nowMs: number = Date.now()): string | null {
  const min = Math.round((nowMs - Date.parse(readAt)) / 60_000)
  if (!Number.isFinite(min) || min <= (holdSeconds * 2) / 60) return null
  return min < 90 ? `read ${min} min ago` : min < 36 * 60 ? `read ${Math.round(min / 60)} hr ago` : `read ${Math.round(min / 1_440)} days ago`
}
export const HOLD = { forecast: FORECAST_S, sale: SALE_S, news: NEWS_S }

// ── Forecast ─────────────────────────────────────────────────────────────────
const forecastCached = unstable_cache(
  async (_fips: string, lat: number, lon: number): Promise<Held<{ forecast: LocalForecast | null; hours: NWSHour[] | null }>> => {
    const [forecast, hours] = await Promise.all([getLocalForecast(lat, lon).catch(() => null), getHourlyForecast(lat, lon).catch(() => null)])
    if (!forecast && !hours) throw new Error('NWS: no forecast')   // never kept
    return stamp({ forecast, hours })
  },
  ['morning-forecast-v1'],
  { revalidate: FORECAST_S },
)
export async function heldForecast(fips: string, lat: number | null, lon: number | null): Promise<Held<{ forecast: LocalForecast | null; hours: NWSHour[] | null }> | null> {
  if (lat == null || lon == null) return null
  try { return await forecastCached(fips, lat, lon) } catch { return null }
}

// ── The nearest barn's latest sale ───────────────────────────────────────────
// The honest absences (no coverage, no recent sale) are answers and are held;
// only a failed read is not.
const saleCached = unstable_cache(
  async (fips: string): Promise<Held<LocalAuctionResult>> => {
    const result = await getLocalAuctionRead(fips)
    if (result.status === 'data_unavailable') throw new Error('auction read unavailable')
    return stamp(result)
  },
  ['morning-sale-v1'],
  { revalidate: SALE_S },
)
export async function heldSale(fips: string): Promise<Held<LocalAuctionResult> | null> {
  try { return await saleCached(fips) } catch { return null }
}

// ── Headlines ────────────────────────────────────────────────────────────────
const newsCached = unstable_cache(
  async (state: string): Promise<Held<NewsItem[]>> => {
    const news = await gatherNews(state || null)
    if (news.error) throw new Error('news: every source failed')
    return stamp(selectHeadlines(news.items, 3))
  },
  ['morning-news-v1'],
  { revalidate: NEWS_S },
)
export async function heldNews(state: string | null): Promise<Held<NewsItem[]> | null> {
  try { return await newsCached((state ?? '').toUpperCase()) } catch { return null }
}

// ── The county list ──────────────────────────────────────────────────────────
// Every county's name and centre — about three thousand short rows that do not
// change — so finding the county for a fips or the one nearest a point is
// arithmetic on a held list, not a database read on every open of the page.
export interface HeldCounty { id: number; fips: string; name: string; state: string; lat: number | null; lon: number | null }
const countiesCached = unstable_cache(
  async (): Promise<HeldCounty[]> => {
    const db = createServiceClient()
    const all: HeldCounty[] = []
    for (let from = 0; from < 6_000; from += 1_000) {
      const { data, error } = await db.from('counties').select('id, fips, name, state, lat, lon').order('fips').range(from, from + 999)
      if (error) throw new Error(error.message)
      all.push(...((data ?? []) as HeldCounty[]))
      if ((data ?? []).length < 1_000) break
    }
    if (all.length === 0) throw new Error('counties: empty read')
    return all
  },
  ['morning-counties-v1'],
  { revalidate: COUNTIES_S },
)
/** Every county. Throws when there is no copy and the read failed. */
export async function heldCounties(): Promise<HeldCounty[]> { return countiesCached() }
