import 'server-only'
import { headers } from 'next/headers'
import { createServiceClient } from '@/lib/supabase'
import { auctionSeriesFrom, type HistRow } from '@/lib/markets/series'
import type { Dot, SaleReport } from '@/lib/markets/board'

// ─── The Markets board's reads (Block 65) ────────────────────────────────────
// One read of the sale history for every barn the page can name — his own and
// the ones within the comparison radius — at its CURRENT revision. The herd
// anchor, the dots and the barn comparison all read this one copy.

/** How far back the board reads sales: eight weekly dots, with room for a summer of skipped weeks. */
const HISTORY_DAYS = 200

export async function readSaleHistory(slugs: string[], nowMs: number = Date.now()): Promise<HistRow[] | null> {
  if (slugs.length === 0) return []
  const since = new Date(nowMs - HISTORY_DAYS * 86_400_000).toISOString().slice(0, 10)
  try {
    const { data, error } = await createServiceClient()
      .from('mars_price_history')
      .select('slug_id, barn_name, report_date, rows, revision, superseded_by')
      .in('slug_id', slugs)
      .gte('report_date', since)
      .order('report_date', { ascending: false })
      .limit(2000)
    if (error || !data) return null
    return (data as HistRow[]).filter(r => r.superseded_by == null)
  } catch { return null }
}

/** Steers and heifers at 500–600 lb at one barn — what a page with no bunch on it shows. */
export interface ClassRow { cls: 'Steers' | 'Heifers'; price: number; move: number | null; since: string | null; thin: boolean; asOf: string; dots: Dot[] }

export function classRows(history: SaleReport[] | null, slug: string | null): ClassRow[] {
  if (!history || !slug) return []
  const series = auctionSeriesFrom((history as HistRow[]).filter(h => h.slug_id === slug))
  const out: ClassRow[] = []
  for (const cls of ['Steers', 'Heifers'] as const) {
    const pts = series.find(s => s.cls === cls && s.band === '500')?.points ?? []
    const last = pts.at(-1), before = pts.at(-2)
    if (!last) continue
    const comparable = !!before && !last.thin && !before.thin
    out.push({
      cls, price: last.price, thin: last.thin, asOf: last.date,
      move: comparable ? Math.round((last.price - before!.price) * 100) / 100 : null,
      since: comparable ? before!.date : null,
      dots: pts.map(p => ({ date: p.date, price: p.price, head: p.head, thin: p.thin })),
    })
  }
  return out
}

/**
 * OFF PRODUCTION ONLY, like the clock in lib/held.ts: a check may ask the barn
 * comparison for its two fixture barns (x-barn-fixture: 1) — one whose sale is
 * 30 days old, one that sold 12 head. Production ignores the header.
 */
export async function barnFixtureAsked(): Promise<boolean> {
  if (process.env.VERCEL_ENV === 'production') return false
  try { return (await headers()).get('x-barn-fixture') === '1' } catch { return false }
}
