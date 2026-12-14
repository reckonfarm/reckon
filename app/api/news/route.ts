import { NextResponse, type NextRequest } from 'next/server'
import { createServiceClient } from '@/lib/supabase'
import { selectHeadlines, type NewsItem } from '@/lib/news-rank'
import { gatherNews, type SourceStatus } from '@/lib/news-read'

// GET /api/news — on-request, region-aware ag-news aggregator.
//
// Cloned from the /api/layers/usdm proxy pattern: each upstream feed gets its own
// AbortController timeout cleared in finally, fetched with next:{revalidate:600} so
// the heavy work (4 external feeds) is shared in the data cache and "current within
// ~10 min". A single feed that fails/times-out/returns junk is SKIPPED — the route
// serves the rest and never 500s. Only if ALL feeds fail do we return error:true
// with no-store (a failure is never cached as success).
//
// Region: ?fips= (→ counties→state, the same lookup /cattle runs) or, absent that,
// the x-vercel-ip-country-region geo header (same signal the homepage driest chips
// use). With a known state, regional-source and region-mentioning items are boosted
// to the top and flagged regional:true (the UI's "Near you" badge). No new auth.
//
// COPYRIGHT: we emit headline + short snippet (~200 chars) + link out ONLY. Never
// full article text.
//
// ?limit=N (Block 7B.1) caps what crosses the wire. It is applied AFTER the shared
// ranking in lib/news-rank.ts, never before — see that file for why the route
// cannot slice its own order. Absent limit = the full list in the legacy order,
// so the parked MarketsNews feed is byte-for-byte unaffected. Every response
// carries `total`, the candidate count before truncation, because a card that
// asked for 3 has no other way to know a fourth exists.

// ─── region resolution (no new auth) ──────────────────────────────────────────

async function resolveState(req: NextRequest): Promise<string | null> {
  const fips = req.nextUrl.searchParams.get('fips')
  if (fips) {
    try {
      const db = createServiceClient()
      const { data } = await db.from('counties').select('state').eq('fips', fips).single()
      const st = (data as { state: string } | null)?.state
      if (st) return st.toUpperCase()
    } catch {
      // fall through to the geo header — fips lookup failing is non-fatal
    }
  }
  const region = req.headers.get('x-vercel-ip-country-region') ?? ''
  return region.length === 2 ? region.toUpperCase() : null
}

// ─── response shaping ─────────────────────────────────────────────────────────

// A card asks for what it renders. The ceiling is a sanity bound, not a policy:
// anything wanting the whole river omits the parameter entirely.
const MAX_LIMIT = 100

function parseLimit(req: NextRequest): number | null {
  const raw = req.nextUrl.searchParams.get('limit')
  if (raw == null || raw.trim() === '') return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return null // garbage reads as "no cap", never as zero items
  return Math.min(Math.floor(n), MAX_LIMIT)
}

const CACHE_HEADERS = {
  // Region varies by ?fips and ?limit (in the URL → CDN-keyed) and by the geo
  // header (→ Vary so the edge can't serve one region's ordering to another).
  'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=600',
  Vary: 'x-vercel-ip-country-region',
}

function respond(
  items: NewsItem[],
  region: string | null,
  sources: SourceStatus[],
  limit: number | null,
  asOf: string | null,
) {
  // No limit → the legacy order, untouched. With a limit, rank first and cut the
  // finished order, so the Nth item is the same item the browser would have picked.
  const out = limit == null ? items : selectHeadlines(items, limit)
  return NextResponse.json(
    { items: out, total: items.length, region, sources, asOf },
    { headers: CACHE_HEADERS },
  )
}

export async function GET(request: NextRequest) {
  const state = await resolveState(request)
  const limit = parseLimit(request)
  // The read itself is lib/news-read.ts (Block 51) — the table first, the live feeds behind it.
  const { items, sources, error, asOf } = await gatherNews(state)
  // All feeds failed → honest error, never cached.
  if (error) {
    return NextResponse.json(
      { items: [], total: 0, error: true, region: state, sources },
      { status: 200, headers: { 'Cache-Control': 'no-store' } },
    )
  }
  return respond(items, state, sources, limit, asOf)
}
