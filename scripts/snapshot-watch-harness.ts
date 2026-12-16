// ─── Snapshot watch harness — when a job is called stopped, locked without a database ──
//
//   npx tsx scripts/snapshot-watch-harness.ts        (nonzero exit on any failure)
//
// Block 58b, ruling 2. The watch runs with every job, so the hourly news job
// reads mars-snapshot's heartbeat seconds after mars-snapshot's own due minute:
// on Dec 16, 2026 it called the job stopped at 05:00:18 UTC, 36 seconds before
// the job finished. A job now gets DUE_GRACE_MIN past a due minute before that
// minute is held against it. Nothing else about the watch moved.

import { resolve } from 'node:path'
import Module from 'node:module'

// lib/snapshots/job opens with `import 'server-only'` (see scripts/perf-probe.ts).
const resolveFilename = (Module as unknown as { _resolveFilename: (...a: unknown[]) => string })._resolveFilename
;(Module as unknown as { _resolveFilename: (...a: unknown[]) => string })._resolveFilename = function (request: unknown, ...rest: unknown[]) {
  if (request === 'server-only') return resolve(process.cwd(), 'scripts/lib/server-only-stub.js')
  return resolveFilename.call(this, request, ...rest)
}

let failures = 0
function check(name: string, pass: boolean, detail: string) {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name} — ${detail}`)
  if (!pass) failures++
}

async function main() {
  // lib/supabase refuses to load without its settings. Nothing here opens a
  // connection — isOverdue and mustHaveRunSince are pure — so they get placeholders.
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'http://harness.invalid'
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'harness'
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'harness'
  const { DUE_GRACE_MIN, SNAPSHOT_JOBS, isOverdue, mustHaveRunSince } = await import('../lib/snapshots/job')
  const mars = SNAPSHOT_JOBS.mars.due, news = SNAPSHOT_JOBS.news.due
  const at = (iso: string) => new Date(iso)
  const say = (b: boolean) => (b ? 'stopped' : 'running')

  check('the grace is one constant: fifteen minutes', DUE_GRACE_MIN === 15, `${DUE_GRACE_MIN} min`)

  // Wed Dec 16, 2026. mars-snapshot is due at 05:00 UTC on weeknights. Its last
  // success before tonight was Monday night's (Tue 05:00:54) — tonight's is still running.
  const TUE = '2026-12-15T05:00:54.000Z', WED = '2026-12-16T05:00:54.000Z'
  const early = isOverdue(mars, TUE, at('2026-12-16T05:00:18Z'))
  check('due at 05:00, finishes at 05:00:54: not called stopped at 05:00:18', early === false, say(early))
  const done = isOverdue(mars, WED, at('2026-12-16T05:16:00Z'))
  check('…and not at 05:16, having finished at 05:00:54', done === false, say(done))

  // Never finished: the last success is from before the run before this one.
  const MON = '2026-12-14T05:00:54.000Z'
  const waiting = isOverdue(mars, MON, at('2026-12-16T05:00:18Z')), given = isOverdue(mars, MON, at('2026-12-16T05:14:59Z')), late = isOverdue(mars, MON, at('2026-12-16T05:16:00Z'))
  check('a job that never finished tonight, after missing last night: not called stopped at 05:00:18 or 05:14:59, called stopped at 05:16',
    waiting === false && given === false && late === true, `05:00:18 ${say(waiting)} · 05:14:59 ${say(given)} · 05:16 ${say(late)}`)
  // What it was before: the same heartbeat, the same second, no grace.
  const old = Date.parse(MON) < mustHaveRunSince(mars, at('2026-12-16T05:00:18Z')).getTime()
  check('without the grace that same job was called stopped 18 seconds into its own due minute', old === true, say(old))

  // Unchanged: twice the cadence, and a job with no success at all.
  const oneLate = isOverdue(mars, TUE, at('2026-12-16T12:00:00Z'))
  check('one missed run is a late run, not a stopped job (twice its cadence, as before)', oneLate === false, say(oneLate))
  const twoLate = isOverdue(mars, TUE, at('2026-12-17T05:16:00Z'))
  check('two missed runs is a stopped job', twoLate === true, say(twoLate))
  check('a job that has never succeeded is stopped', isOverdue(mars, null, at('2026-12-16T05:00:18Z')) === true, 'no heartbeat')
  const hourly = [isOverdue(news, '2026-12-16T03:00:20Z', at('2026-12-16T05:00:18Z')), isOverdue(news, '2026-12-16T03:00:20Z', at('2026-12-16T05:16:00Z')), isOverdue(news, '2026-12-16T04:00:20Z', at('2026-12-16T05:16:00Z'))]
  check('the hourly job: last success 03:00 is running at 05:00:18, stopped at 05:16; last success 04:00 is running at 05:16',
    hourly[0] === false && hourly[1] === true && hourly[2] === false, hourly.map(say).join(' · '))
  const quiet = isOverdue(SNAPSHOT_JOBS.nationalBeef.due, '2026-12-06T04:59:00Z', at('2026-12-16T05:16:00Z'))
  check('a job measured by its longest quiet has no due minute; past ten days quiet it is stopped', quiet === true, say(quiet))

  console.log(failures === 0 ? '\nsnapshot-watch-harness: all checks pass' : `\nsnapshot-watch-harness: ${failures} FAILED`)
  process.exit(failures === 0 ? 0 : 1)
}
main()
