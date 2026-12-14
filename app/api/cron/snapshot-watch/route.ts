import type { NextRequest } from 'next/server'
import { watchSnapshots } from '@/lib/snapshots/job'

// ─── /api/cron/snapshot-watch — is every snapshot job still landing? (54c) ───
// Hourly. Reads each job's own heartbeat from its table and logs ONE error for
// a job that has not succeeded within twice its cadence, wherever that job is
// scheduled — so the nightly check sees a stopped job the day it stops, not
// when a rancher sees an old number. It writes nothing.
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return Response.json({ ok: true, watch: await watchSnapshots() })
}
