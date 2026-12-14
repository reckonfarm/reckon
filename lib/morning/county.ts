import 'server-only'
import { cookies, headers } from 'next/headers'
import { userAgent } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase'
import { COUNTY_COOKIE } from '@/lib/county-cookie'
import { heldCounties } from '@/lib/morning/held'

// ─── Which county, without asking (Block 51, ruling 1) ───────────────────────
// The page never asks where a person is. The county is resolved on the server,
// silently, in this order:
//   asked       ?fips= in the address — someone picked it, or followed a link
//   home        signed in with a ranch: the ranch's home county (the caller's read)
//   remembered  the county this phone remembers (the county cookie)
//   crawler     not a person (below): one fixed county, labelled as itself
//   ip          Vercel's IP location headers → the nearest county centre
// and only when every one of those comes up empty does a caller show the
// search box. Public information only: a county is not ranch data.
//
// The IP answer is a guess — rural cell service often exits the network two
// hundred miles away — so it is never written to the cookie. It stays a guess,
// labelled "Near <city>", until the person picks a county themselves.

export interface CountyRow { id: number; fips: string; name: string; state: string; lat: number | null; lon: number | null }
export type CountySource = 'asked' | 'home' | 'remembered' | 'crawler' | 'ip'
export interface ResolvedCounty { county: CountyRow; source: CountySource; /** 'Billings, MT' — only for an IP guess that named a city. */ near: string | null }

const COLS = 'id, fips, name, state, lat, lon'
const FIPS = /^\d{5}$/

export async function countyByFips(fips: string, db: SupabaseClient = createServiceClient()): Promise<CountyRow | null> {
  if (!FIPS.test(fips)) return null
  // The held list first (Block 51b); a direct read only when there is no list to ask.
  try { return (await heldCounties()).find(c => c.fips === fips) ?? null } catch { /* fall through */ }
  try {
    const { data } = await db.from('counties').select(COLS).eq('fips', fips).maybeSingle()
    return (data as CountyRow | null) ?? null
  } catch { return null }
}

function closest(rows: CountyRow[], lat: number, lon: number): CountyRow | null {
  const cosLat = Math.cos(lat * Math.PI / 180)
  const best = rows.filter(r => r.lat != null && r.lon != null && Math.abs(r.lat - lat) <= 1 && Math.abs(r.lon - lon) <= 1.5)
    .map(r => ({ r, d: (r.lat! - lat) ** 2 + ((r.lon! - lon) * cosLat) ** 2 }))
    .sort((a, b) => a.d - b.d)[0]
  return best ? best.r : null
}

/**
 * The county whose centre is nearest a point. Counties carry a centroid, not a
 * shape, so this is the closest centroid inside a two-degree box — right for a
 * ranch, and the picker is one tap away when it is not. Asked of the held
 * county list (Block 51b), so the point itself never keys a shared copy; a
 * direct read stands behind it. Throws on a failed read (the picker's route
 * says so); callers that guess catch it.
 */
export async function nearestCounty(lat: number, lon: number, db: SupabaseClient = createServiceClient()): Promise<CountyRow | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null
  try { return closest(await heldCounties(), lat, lon) } catch { /* fall through to the direct read */ }
  const { data, error } = await db.from('counties').select(COLS)
    .gte('lat', lat - 1).lte('lat', lat + 1).gte('lon', lon - 1.5).lte('lon', lon + 1.5).limit(200)
  if (error) throw new Error(error.message)
  return closest((data ?? []) as CountyRow[], lat, lon)
}

/** The county this phone remembers, if the cookie holds one. */
export async function rememberedFips(): Promise<string | null> {
  try {
    const v = (await cookies()).get(COUNTY_COOKIE)?.value
    return v && FIPS.test(v) ? v : null
  } catch { return null }
}

/** Vercel's IP location for this request → the nearest county, with the city it named. Null off Vercel, outside the US, or on any failure. */
export async function ipCounty(db: SupabaseClient = createServiceClient()): Promise<{ county: CountyRow; near: string | null } | null> {
  try {
    const h = await headers()
    const country = h.get('x-vercel-ip-country')
    if (country && country.toUpperCase() !== 'US') return null
    const latRaw = h.get('x-vercel-ip-latitude'), lonRaw = h.get('x-vercel-ip-longitude')
    if (!latRaw || !lonRaw) return null
    const county = await nearestCounty(Number(latRaw), Number(lonRaw), db)
    if (!county) return null
    let city = ''
    try { city = decodeURIComponent(h.get('x-vercel-ip-city') ?? '').trim() } catch { city = '' }
    const region = (h.get('x-vercel-ip-country-region') ?? '').trim().toUpperCase()
    const near = city ? `${city.slice(0, 40)}${/^[A-Z]{2}$/.test(region) ? `, ${region}` : ''}` : null
    return { county, near }
  } catch { return null }
}

// ── Crawlers do not get an IP guess (Block 54b, ruling 2) ────────────────────
// A crawler's address is a datacenter: every refresh error of one production
// day was a monitor's `HEAD /` located in Loudoun County VA, Santa Clara CA or
// Grant County WA — forecasts read and held for counties no rancher asked for.
// Something that is not a person, with no ?fips= and no county cookie, gets
// one fixed county, labelled as that county, so one held copy serves them all.
//
// Vercel's documented bot signal is BotID's checkBotId(), which needs its
// client script on the page and is built for guarding writes; for a read-only
// page the user agent is the signal: Next's own crawler list (isBot), plus the
// fetchers that are not on it, plus any request that names no language in
// Accept-Language — every browser a person holds names one; a monitor's HEAD
// sends none, or "*".
export const CRAWLER_FIPS = '30069'   // Petroleum County, MT
const FETCHER = /bot\b|crawl|spider|preview|monitor|uptime|pingdom|curl\/|wget\/|python-requests|node-fetch|undici|go-http-client|okhttp|lighthouse|vercel-screenshot|facebookexternalhit|slackbot|whatsapp|telegram|discord|embedly|skypeuripreview/i
export async function isCrawler(): Promise<boolean> {
  try {
    const h = await headers()
    const ua = h.get('user-agent') ?? ''
    return !ua || userAgent({ headers: h }).isBot || FETCHER.test(ua) || !/[a-z]/i.test(h.get('accept-language') ?? '')
  } catch { return false }
}

/**
 * Steps 2–3, plus a county asked for in the address: the public resolution,
 * for anyone with no ranch home county in play. Null = every step failed.
 */
export async function resolvePublicCounty(asked?: string | null): Promise<ResolvedCounty | null> {
  const db = createServiceClient()
  if (asked) {
    const county = await countyByFips(asked, db)
    if (county) return { county, source: 'asked', near: null }
  }
  const remembered = await rememberedFips()
  if (remembered) {
    const county = await countyByFips(remembered, db)
    if (county) return { county, source: 'remembered', near: null }
  }
  if (await isCrawler()) {
    const county = await countyByFips(CRAWLER_FIPS, db)
    if (county) return { county, source: 'crawler', near: null }
  }
  const ip = await ipCounty(db)
  return ip ? { county: ip.county, source: 'ip', near: ip.near } : null
}

/** Does this request carry a Supabase session cookie? The cheap server-side "signed in" (the header's own test). */
export async function hasSessionCookie(): Promise<boolean> {
  try { return (await cookies()).getAll().some(c => /^sb-.*-auth-token(\.\d+)?$/.test(c.name) && c.value.length > 0) } catch { return false }
}
