import { NextResponse } from 'next/server'
import { RADAR_SERVICE } from '@/app/dashboard/components/layers'

// GET /api/layers/radar — the National Weather Service radar FRAME LIST (no key).
//
// Block 63: radar comes from the Weather Service. The source is NOAA's
// `radar/radar_base_reflectivity_time` ImageServer (MRMS quality-controlled base
// reflectivity, the picture radar.weather.gov draws). Its catalog holds one raster
// per frame per region, each with the time it is valid from (`idp_validtime`). This
// proxy reads the lower-48 rasters, oldest first, and returns just what the client
// needs to draw one and say how old it is: the raster's id and its valid time.
//
// Why the id and not a `time=` parameter: a frame is valid from its own time until
// the next one's, so a request at exactly a frame's time also matches the frame
// before it and the service draws the OLDER one; and the newest frame has no later
// end, so a second past it draws nothing. Locking the picture to one raster id is
// exact, and its URL never means a different picture (NOAA lets a browser keep an
// export for twelve hours, so a "latest" URL with no frame in it would go stale).
//
// Mirrors /api/layers/usdm & /api/layers/alerts: AbortController timeout, honest
// output, short cache.
//   • success → { service, frames:[{ id, time epoch-seconds }], error:false }
//   • failure / timeout / bad payload → { service:null, frames:[], error:true }, no-store
// error:true is set ONLY on a real failure, so the map shows "Radar temporarily
// unavailable" rather than a misleading blank frame. An OLD newest frame is not a
// failure here: its time goes out as it is, and the map says how old it is.

const UA = 'Dryline/1.0 (ranch drought monitor; opensource)' // same contact as lib/nws.ts

const QUERY =
  `${RADAR_SERVICE}/query?where=${encodeURIComponent("idp_subset = 'CONUS'")}` +
  '&outFields=objectid,idp_validtime&returnGeometry=false&orderByFields=idp_validtime%20ASC&f=json'

export async function GET() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(QUERY, {
      signal: controller.signal,
      headers: { 'User-Agent': UA },
      next: { revalidate: 60 }, // a new frame lands every five to eight minutes
    })
    if (!res.ok) throw new Error(`NOAA radar ${res.status}`)

    const data = await res.json()
    const features = data?.features
    if (data?.error || !Array.isArray(features)) throw new Error('NOAA radar returned an unexpected payload')

    const frames = (features as Array<{ attributes?: { objectid?: unknown; idp_validtime?: unknown } }>)
      .map(f => ({ id: f?.attributes?.objectid, ms: f?.attributes?.idp_validtime }))
      .filter((f): f is { id: number; ms: number } => typeof f.id === 'number' && typeof f.ms === 'number')
      .map(f => ({ id: f.id, time: Math.round(f.ms / 1000) }))
    if (frames.length === 0) throw new Error('NOAA radar has no frames')

    return NextResponse.json(
      { service: RADAR_SERVICE, frames, error: false },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } },
    )
  } catch {
    return NextResponse.json(
      { service: null, frames: [], error: true },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    )
  } finally {
    clearTimeout(timeout)
  }
}
