import 'server-only'
import type { createClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { resolveBarns, type ResolveResult } from '@/lib/barn-resolver'
import { estimateHerd, type HerdEstimate } from '@/lib/herd-estimate'
import { buildTrend, type TrendData, type HerdHistoryRow, type PriceHistoryRow } from '@/lib/trend'
import { getLrpMatrix } from '@/lib/lrp-service'
import { buildOutlook, type OutlookData } from '@/lib/outlook'
import type { Lot } from '@/lib/herd'

// The user-scoped SSR supabase client (lib/supabase-server createClient). Passed IN so the
// caller owns the auth context — the herd_estimate_history read must stay RLS-scoped to the
// owner, so the helper never mints its own client.
type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>

export interface HerdAnchor {
  estimate: HerdEstimate
  trend: TrendData | null
  outlook: OutlookData | null
}

// Orchestrates the herd-value anchor — this week's HerdEstimate (cash) + Trend + Outlook —
// from already-resolved inputs. Extracted verbatim from app/herd/page.tsx so /herd and the
// dashboard can share one path; no behavior change. The caller resolves homeFips and passes
// the user-scoped supabase client (RLS). createServiceClient (service-role, no auth context)
// for the price-history read is fine here. Trend/Outlook degrade to null; the estimate does not.
export async function getHerdAnchor(input: {
  lots: Lot[]
  homeFips: string
  supabase: ServerSupabaseClient
  // Already-resolved barns for homeFips (views2, commit 2) — the Markets body
  // shares one resolution with the Local auction card when the counties match.
  resolved?: ResolveResult
  // The ranch whose history to read (050). Without it the membership policy still
  // scopes the read, but a person on two ranches would see both.
  ranchId?: string | null
  // Block 65 — the local barns' sale history, when the caller has already read it
  // (Markets reads every nearby barn's once). null = that read failed.
  priceHistory?: PriceHistoryRow[] | null
}): Promise<HerdAnchor> {
  const { lots, homeFips, supabase, ranchId = null } = input

  const resolved = input.resolved ?? await resolveBarns(homeFips)

  // Trend reads (additive — degrade honestly; never block the estimate above). Herd history
  // via the user-scoped SSR client so the owner-SELECT RLS scopes to the caller; price
  // history via service-role (RLS-none). A read error → null → the panel shows "unavailable".
  // Block B: the three reads need nothing from one another, so they run side by side —
  // in series they were 700 ms of the Markets body's wait, the slowest thing on the page.
  const localSlugs = resolved.local.map(b => b.slug_id)
  const [herdHistory, priceHistory, matrix] = await Promise.all([
    (async (): Promise<HerdHistoryRow[] | null> => {
      try {
        let q = supabase
          .from('herd_estimate_history')
          .select('snapshot_date, total_value, lots_priced')
          .order('snapshot_date', { ascending: false })
          .limit(2)
        if (ranchId) q = q.eq('ranch_id', ranchId)
        const { data, error } = await q
        return error ? null : ((data ?? []) as HerdHistoryRow[])
      } catch { return null }
    })(),
    (async (): Promise<PriceHistoryRow[] | null> => {
      if (input.priceHistory !== undefined) return input.priceHistory
      if (localSlugs.length === 0) return []
      try {
        const { data, error } = await createServiceClient()
          .from('mars_price_history')
          .select('slug_id, report_date, rows')
          .in('slug_id', localSlugs)
          .order('report_date', { ascending: false })
        return error ? null : ((data ?? []) as PriceHistoryRow[])
      } catch { return null }
    })(),
    // Outlook input (additive — degrade honestly; never block estimate/trend). Feeder LRP coverage
    // price is the national CME index, so the MT seed carries the national floor (state-
    // agnostic for feeder). getLrpMatrix never throws; buildOutlook is pure.
    getLrpMatrix('MT'),
  ])

  // Block 40b: the estimate reads the price history too — a class missing from the fresh report prices off the last report that had it.
  const estimate = estimateHerd({ lots }, resolved, priceHistory)
  const trend = buildTrend({ resolved, estimate, lots, herdHistory, priceHistory })

  const outlook = buildOutlook({ lots, matrix })

  return { estimate, trend, outlook }
}
