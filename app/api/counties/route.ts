import type { NextRequest } from 'next/server'
import { createServiceClient } from '@/lib/supabase'
import { nearestCounty } from '@/lib/morning/county'

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl
  const search = searchParams.get('search')?.trim()
  const state  = searchParams.get('state')?.trim().toUpperCase()
  const lat = Number(searchParams.get('lat')), lon = Number(searchParams.get('lon'))

  const db = createServiceClient()

  // Block 49: ?lat=&lon= → the one county nearest that point (the picker's
  // "Near me"). The rule is nearestCounty's (lib/morning/county.ts) — the same
  // one the morning page uses for an IP location.
  if (Number.isFinite(lat) && Number.isFinite(lon) && searchParams.has('lat')) {
    try {
      const best = await nearestCounty(lat, lon, db)
      return Response.json(best ? [best] : [])
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : 'county read failed' }, { status: 500 })
    }
  }

  // Require at least one filter — never dump all 3 k+ rows to the client
  if (!search && !state) {
    return Response.json([])
  }

  let query = db
    .from('counties')
    .select('id, fips, name, state, lat, lon')
    .order('name')
    .limit(30)

  if (search) {
    // Numeric input → search FIPS prefix; otherwise search name (case-insensitive)
    if (/^\d+$/.test(search)) {
      query = query.or(`fips.ilike.${search}%,name.ilike.%${search}%`)
    } else {
      query = query.ilike('name', `%${search}%`)
    }
  }

  if (state) {
    query = query.eq('state', state)
  }

  const { data, error } = await query

  if (error) {
    return Response.json({ error: error.message }, { status: 500 })
  }

  return Response.json(data ?? [])
}
