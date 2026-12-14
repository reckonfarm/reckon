import type { NextRequest } from 'next/server'
import { run } from '@/lib/snapshots/news'
import { SNAPSHOT_JOBS, snapshotRoute } from '@/lib/snapshots/job'

// ─── /api/cron/news-snapshot — the headlines, every 30 minutes (Block 54c) ───
// Exactly what scripts/news-snapshot.ts does (they call one function), on a
// scheduler that keeps time. The GitHub workflow stays as a manual backup with
// its schedule removed, so two schedulers never write at once.
//   curl -H "Authorization: Bearer $CRON_SECRET" https://www.dryline.farm/api/cron/news-snapshot
export const dynamic = 'force-dynamic'
export const maxDuration = 60   // eleven feeds in parallel, 10 s each at the outside; the workflow allowed 10 min for npm ci, not for this

export function GET(request: NextRequest) {
  return snapshotRoute(request, SNAPSHOT_JOBS.news, run)
}
