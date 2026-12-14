import type { NextRequest } from 'next/server'
import { run } from '@/lib/snapshots/national-beef'
import { SNAPSHOT_JOBS, snapshotRoute } from '@/lib/snapshots/job'

// ─── /api/cron/national-beef-snapshot — Tue and Sat 05:00 UTC (Block 54c) ────
// Exactly what scripts/national-beef-snapshot.ts does (one function), on a
// scheduler that keeps time. Tuesday catches Monday's 5-Area publish and the
// OKC sale; Saturday is the corrections pass. The workflow is the manual backup.
export const dynamic = 'force-dynamic'
export const maxDuration = 300  // two USDA reads, 60 s each at the outside

export function GET(request: NextRequest) {
  return snapshotRoute(request, SNAPSHOT_JOBS.nationalBeef, run)
}
