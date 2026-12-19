import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ranchOwnSpot } from '@/lib/places/anchor'
import { forecastCell } from '@/lib/nws'
import { countyLabel } from '@/lib/county-label'

// ─── Which point a forecast is for — THE one place (Block 74, ruling 2) ──────
//
// A county centre can be forty miles from the ranch. When a signed-in ranch has
// a spot of its own — its drawn ground, else its last positioned record, the
// same answer the strip under the ranch map has always used — every forecast
// surface reads THAT point: the forecast panel, This week on my ground, the
// morning card. Signed out, a ranch with no spot, or a county the person is
// only looking at (not the ranch's own): the county centre, as before.
//
// Each surface says which it used, in the `label`. County-level things — the
// drought class, LFP, the rain normal — never come through here.
//
// One fetch, not two: when the ranch's point and the county's fall in the same
// NWS grid cell the forecast is the same forecast, so the county's point is the
// one asked for (it is the copy every visitor to that county already shares).
// The label still says the ranch — it is the ranch's forecast.

export interface ForecastPoint {
  lat: number
  lon: number
  scope: 'ranch' | 'county'
  /** "For your ranch" · "For Petroleum County" */
  label: string
}

export const FOR_RANCH = 'For your ranch'
export const forCounty = (name: string) => `For ${countyLabel(name)}`

export async function forecastPoint(opts: {
  county: { fips: string; name: string; lat: number | null; lon: number | null }
  supabase?: SupabaseClient | null
  userId?: string | null
  /** The ranch's home county. The ranch's spot stands in only for ITS county. */
  homeFips?: string | null | Promise<string | null>
}): Promise<ForecastPoint | null> {
  const { county } = opts
  const centre = county.lat != null && county.lon != null ? { lat: county.lat, lon: county.lon } : null
  const asCounty: ForecastPoint | null = centre ? { ...centre, scope: 'county', label: forCounty(county.name) } : null
  if (!opts.supabase || !opts.userId) return asCounty
  try {
    const home = await opts.homeFips
    if (!home || home !== county.fips) return asCounty
    const spot = await ranchOwnSpot(opts.supabase)
    if (!spot) return asCounty
    if (centre) {
      const [a, b] = await Promise.all([forecastCell(spot.lat, spot.lng), forecastCell(centre.lat, centre.lon)])
      if (a && b && a === b) return { ...centre, scope: 'ranch', label: FOR_RANCH }
    }
    return { lat: spot.lat, lon: spot.lng, scope: 'ranch', label: FOR_RANCH }
  } catch { return asCounty }
}
