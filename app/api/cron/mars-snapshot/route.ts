import type { NextRequest } from 'next/server'
import { run as runMars } from '@/lib/snapshots/mars'
import { run as runHerdEstimate } from '@/lib/snapshots/herd-estimate'
import { SNAPSHOT_JOBS, snapshotRoute } from '@/lib/snapshots/job'

// ─── /api/cron/mars-snapshot — the sale reports, weekdays 05:00 UTC (Block 54c) ─
// The two steps of mars-snapshot.yml, in its order and with its rule: the
// prices first; then the day's herd-value history, valued off those prices,
// which may fail without failing the prices (the workflow's continue-on-error).
// Once a day and no more often: the history row is keyed by the day, so a
// second run would rewrite what the first one recorded.
export const dynamic = 'force-dynamic'
export const maxDuration = 300  // the three reports are read side by side, 60 s each with the script's own two backed-off retries (30 s, 120 s). A barn that needs both retries AND times out a third time would pass 300 s; that run fails honestly and the next weekday is its retry.

export function GET(request: NextRequest) {
  return snapshotRoute(request, SNAPSHOT_JOBS.mars, async ({ dryRun }) => {
    const prices = await runMars({ dryRun })
    if (dryRun) return { prices, herdEstimate: 'not run on a dry run — it writes' }
    try { return { prices, herdEstimate: await runHerdEstimate() } } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      console.warn(`[snapshot] herd-estimate-snapshot failed (the prices landed): ${error}`)
      return { prices, herdEstimate: { ok: false, error } }
    }
  })
}
