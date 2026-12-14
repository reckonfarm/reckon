import 'server-only'
import { unstable_cache } from 'next/cache'
import { heldRead, type Held } from '@/lib/held'
import { createServiceClient } from '@/lib/supabase'
import type { LocalForecast, NWSHour } from '@/lib/nws'
import { getLocalAuctionRead, type LocalAuctionResult } from '@/lib/local-auction-service'
import { gatherNews } from '@/lib/news-read'
import { selectHeadlines, type NewsItem } from '@/lib/news-rank'
import { readLocalForecast, readHourlyForecast } from '@/lib/nws'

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
// Each is a held read (lib/held.ts): past its time a copy is still served while
// a fresh one is read behind it and FINISHED after the response (Block 54b —
// the refresh used to be cut off, and a quiet county's forecast sat for days).
// A read that fails is never kept and never replaces the last good copy.
//
// Two rules that keep that honest:
//   · PUBLIC ONLY. The key is a county or a state. Nothing about a person or a
//     ranch goes in here; the signed-in place numbers are never held this way.
//   · EVERY COPY CARRIES WHEN IT WAS READ. The page keeps each number's own
//     as-of (the forecast hour, the sale date) and, once a copy is older than
//     it should ever be on a good day, says how old it is.

export type { Held } from '@/lib/held'
export { heldAge } from '@/lib/held'

const FORECAST_S = 600, SALE_S = 1_800, NEWS_S = 600, COUNTIES_S = 86_400
const DAY_S = 86_400
export const HOLD = { forecast: FORECAST_S, sale: SALE_S, news: NEWS_S }
/**
 * A forecast older than this many holds says so in words nobody can miss:
 * eighteen ten-minute holds is three hours.
 */
export const FORECAST_OLD_HOLDS = 18

// ── Forecast ─────────────────────────────────────────────────────────────────
// A forecast a day old is not a forecast: past a day there is no copy.
export type HeldForecast = Held<{ forecast: LocalForecast | null; hours: NWSHour[] | null }>
export async function heldForecast(fips: string, lat: number | null, lon: number | null): Promise<HeldForecast | null> {
  if (lat == null || lon == null) return null
  return heldRead({ source: 'forecast', key: fips, hold: FORECAST_S, keep: DAY_S }, async () => {
    const [forecast, hours] = await Promise.all([readLocalForecast(lat, lon).catch(() => null), readHourlyForecast(lat, lon).catch(() => null)])
    if (!forecast && !hours) throw new Error('NWS: no forecast')   // never kept
    return { forecast, hours }
  })
}

// ── The nearest barn's latest sale ───────────────────────────────────────────
// The honest absences (no coverage, no recent sale) are answers and are held;
// only a failed read is not.
export async function heldSale(fips: string): Promise<Held<LocalAuctionResult> | null> {
  return heldRead({ source: 'sale', key: fips, hold: SALE_S, keep: 7 * DAY_S }, async () => {
    const result = await getLocalAuctionRead(fips)
    if (result.status === 'data_unavailable') throw new Error('auction read unavailable')
    return result
  })
}

// ── Headlines ────────────────────────────────────────────────────────────────
// By state, because which headlines lead varies by state. The national sources
// are in every state's list (gatherNews reads all of them, whatever the state).
//
// Block 54b, ruling 3 — news never comes back empty. Beside each state's copy
// there is one NATIONAL copy (no state), kept a week. When a state has no copy
// and its read fails, the national copy stands in, carrying its own read time
// so the page says how old it is. Every state read keeps the national copy
// warm behind it, so it exists before the day it is needed.
const NATIONAL = 'US'
//
// Block 54c — a copy carries its AS-OF: when the headlines were read from their
// sources, which for the snapshot is its last good run, hours before this copy
// was made if the job is late. The page states that age, not the copy's.
// (Keys end :2 — the copies before this were a bare list.)
export interface Headlines { items: NewsItem[]; asOf: string | null }
const readHeadlines = (state: string | null) => async (): Promise<Headlines> => {
  const news = await gatherNews(state)
  if (news.error) throw new Error('every source failed')
  return { items: selectHeadlines(news.items, 3), asOf: news.asOf }
}
const heldNational = () => heldRead({ source: 'news', key: `${NATIONAL}:2`, hold: NEWS_S, keep: 7 * DAY_S }, readHeadlines(null))
export async function heldNews(state: string | null): Promise<Held<Headlines> | null> {
  const code = (state ?? '').toUpperCase()
  if (!code) return heldNational()
  const [own, national] = await Promise.all([
    heldRead({ source: 'news', key: `${code}:2`, hold: NEWS_S, keep: DAY_S }, readHeadlines(code)),
    heldNational(),
  ])
  return own && own.value.items.length > 0 ? own : national && national.value.items.length > 0 ? national : own ?? national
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
