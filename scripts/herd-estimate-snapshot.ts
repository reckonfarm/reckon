// The manual backup for the scheduled job (Block 54c). The job's body lives in
// lib/snapshots/herd-estimate.ts, and /api/cron/mars-snapshot runs the SAME function on Vercel's
// scheduler. This file loads .env and calls it, so `npx tsx scripts/herd-estimate-snapshot.ts` — and the
// GitHub workflow's manual run — do exactly what the schedule does.
//
//   npx tsx scripts/herd-estimate-snapshot.ts

// @next/env must load before the job's module reads process.env.
import { loadEnvConfig } from '@next/env'
loadEnvConfig(process.cwd())

async function main() {
  const { run } = await import('../lib/snapshots/herd-estimate')
  await run()
}
main().catch(err => {
  console.error('[herd-estimate-snapshot] failed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
