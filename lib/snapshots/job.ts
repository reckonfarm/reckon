import 'server-only'
import type { NextRequest } from 'next/server'
import { getCache } from '@vercel/functions'
import { createServiceClient } from '@/lib/supabase'

// ─── A snapshot job on Vercel's scheduler (Block 54c) ────────────────────────
// News and the sale prices ran on GitHub's scheduler, which is best-effort and
// was not keeping them: news, asked for every 30 minutes, ran six times in
// three and a half days. Each job is now a route under /api/cron that calls the SAME
// function its script calls (lib/snapshots/<job>.ts), on a scheduler that
// keeps the minute. This file is what every such route shares:
//
//   · the secret check the other cron routes use — no CRON_SECRET, no run;
//   · honest failure: a run that fails answers 500 and logs ONE warning
//     naming the job (Vercel does not retry; the next tick is the retry);
//   · the watch: after every run, each job's own heartbeat is read from its
//     table. One that has not succeeded within twice its cadence logs ONE
//     error naming it — once per six hours, not once per tick.
//
// `?dry=1` fetches and parses and writes nothing — how a check proves a
// source answers from Vercel's network before a schedule depends on it.

/** When a job is due: every `minutes` of every `hours` on `days` (UTC; 0 = Sunday). */
export interface Due { minutes: number[]; hours: number[] | 'every'; days: number[] | 'every' }

export interface SnapshotJob {
  name: string
  /** Where its last success is written: a column the job stamps on every good run. */
  heartbeat: { table: string; column: string }
  /** Its schedule, or — for a job whose table only moves when the source publishes — the longest quiet a healthy job has. */
  due: Due | { quietHours: number }
}

// The jobs this scheduler runs. vercel.json carries the same times; a job added there is added here.
export const SNAPSHOT_JOBS: Record<'news' | 'mars' | 'nationalBeef', SnapshotJob> = {
  news: { name: 'news-snapshot', heartbeat: { table: 'news_items', column: 'ingested_at' }, due: { minutes: [0], hours: 'every', days: 'every' } },
  mars: { name: 'mars-snapshot', heartbeat: { table: 'mars_price_snapshots', column: 'ingested_at' }, due: { minutes: [0], hours: [5], days: [1, 2, 3, 4, 5] } },
  // Its rows are stamped only when a week is first written, so its heartbeat moves weekly, not per run: ten days quiet is two missed weeks.
  nationalBeef: { name: 'national-beef-snapshot', heartbeat: { table: 'national_beef_snapshots', column: 'ingested_at' }, due: { quietHours: 240 } },
}

/**
 * The moment a job must have succeeded since: the run BEFORE its most recent
 * one ("twice its cadence" — one late run is a late run, two is a stopped job).
 */
export function mustHaveRunSince(due: SnapshotJob['due'], now: Date = new Date()): Date {
  if ('quietHours' in due) return new Date(now.getTime() - due.quietHours * 3_600_000)
  const t = new Date(now); t.setUTCSeconds(0, 0)
  let seen = 0
  for (let i = 0; i < 15 * 1_440; i++, t.setUTCMinutes(t.getUTCMinutes() - 1)) {
    const on = due.minutes.includes(t.getUTCMinutes()) && (due.hours === 'every' || due.hours.includes(t.getUTCHours())) && (due.days === 'every' || due.days.includes(t.getUTCDay()))
    if (on && ++seen === 2) return new Date(t)
  }
  return new Date(0)
}

/**
 * Block 58b: a job gets this long past its due minute before that minute is held
 * against it. The watch runs with every job; one that ran at 05:00:18 called
 * the 05:00 job stopped 36 seconds before it finished.
 */
export const DUE_GRACE_MIN = 15

/** Has this job stopped? No success at all, or none since the run before its last one — each given DUE_GRACE_MIN to land. Pure. */
export function isOverdue(due: SnapshotJob['due'], last: string | null, now: Date = new Date()): boolean {
  return !last || Date.parse(last) < mustHaveRunSince(due, new Date(now.getTime() - DUE_GRACE_MIN * 60_000)).getTime()
}

const OVERDUE_SAID_S = 6 * 3_600
const said = () => getCache({ namespace: 'snapshots-v1' })

/** Read every job's heartbeat; log one error for each that has stopped. Never throws. */
export async function watchSnapshots(now: Date = new Date()): Promise<{ job: string; last: string | null; overdue: boolean }[]> {
  const db = createServiceClient()
  const out: { job: string; last: string | null; overdue: boolean }[] = []
  for (const job of Object.values(SNAPSHOT_JOBS)) {
    try {
      const { data, error } = await db.from(job.heartbeat.table).select(job.heartbeat.column).order(job.heartbeat.column, { ascending: false }).limit(1)
      if (error) throw new Error(error.message)
      const last = ((data?.[0] as unknown as Record<string, string | null> | undefined)?.[job.heartbeat.column]) ?? null
      const since = mustHaveRunSince(job.due, new Date(now.getTime() - DUE_GRACE_MIN * 60_000))
      const overdue = isOverdue(job.due, last, now)
      out.push({ job: job.name, last, overdue })
      if (!overdue) continue
      let already = false
      try { already = !!(await said().get(`overdue:${job.name}`)) } catch { /* no cache: say it */ }
      if (already) continue
      console.error(`[snapshot] ${job.name} has not succeeded since ${last ?? 'ever'} — it was due by ${since.toISOString()} and again since. What it feeds is going stale.`)
      try { await said().set(`overdue:${job.name}`, now.toISOString(), { ttl: OVERDUE_SAID_S, name: 'snapshot overdue said' }) } catch { /* said again next tick */ }
    } catch (err) {
      console.warn(`[snapshot] could not read the heartbeat of ${job.name}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }
  return out
}

/** The route every snapshot job is: secret, run, honest answer, then the watch. */
export async function snapshotRoute<T>(request: NextRequest, job: SnapshotJob, run: (opts: { dryRun: boolean }) => Promise<T>): Promise<Response> {
  if (!process.env.CRON_SECRET || request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const dryRun = request.nextUrl.searchParams.get('dry') === '1'
  let body: Record<string, unknown>, status = 200
  try {
    body = { ok: true, job: job.name, result: await run({ dryRun }) }
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    console.warn(`[snapshot] ${job.name} failed${dryRun ? ' (dry run)' : ''}: ${error}`)
    body = { ok: false, job: job.name, error }; status = 500
  }
  const watch = await watchSnapshots().catch(() => [])
  return Response.json({ ...body, watch }, { status })
}
