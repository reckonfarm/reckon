import Link from 'next/link'
import { createClient } from '@/lib/supabase-server'
import { privateTitle } from '@/lib/private-title'
import { getRanchLots, lotPurposeSupported } from '@/lib/herd-lots'
import { readFollowed } from '@/lib/herd-follow'
import { lastWorkByLot, whereByLot } from '@/lib/ranch-summary'
import { countsByLot } from '@/lib/cattle/count-reads'
import { standingMoves } from '@/lib/cattle/join-reads'
import { pairedOut } from '@/lib/cattle/join'
import { ranchYearStart } from '@/lib/jobs/format'
import SiteHeader from '@/app/components/SiteHeaderServer'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import HerdForm from './HerdForm'
import ExampleBanner from '@/app/components/ExampleBanner'
import { exampleRanch, exampleLastWork } from '@/lib/example-ranch'

// ─── /ranch/cattle — the Cattle section: lot identity only (Block 6B, commit 1) ──
// One row per lot: head count, name, purpose, last recorded work, "View market
// comparison" → /markets?lot={id}, Archive behind the row menu. Pricing does not
// lead the cattle page: the herd estimate and every comparison live on Markets.
// No current place — the model holds no lot placement; nothing is inferred.
export const dynamic = 'force-dynamic'
export const generateMetadata = () => privateTitle('Cattle')

export default async function CattlePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // Block 49 (R2): signed out, the bunches are the example ranch's.
  const asOf = new Date().toISOString()   // Block 72: before the bunches are read — a move the ranch takes after this is laid over them
  const lots = user ? await getRanchLots(supabase, user.id) : exampleRanch().lots
  const [lastWork, where, purposeSupported, followed, counts, moves] = user ? await Promise.all([
    lastWorkByLot(supabase, lots.map(l => l.id)).catch(() => ({})),
    whereByLot(supabase, lots).catch(() => ({})),
    lotPurposeSupported(supabase).catch(() => false),
    readFollowed(supabase, user.id).catch(() => [] as string[]),
    countsByLot(supabase, lots.map(l => l.id), { names: true }).catch(() => ({})),   // Block 68: each bunch's counts and calf tallies
    standingMoves(supabase, ranchYearStart()).catch(() => []),   // Block 72: this year's moves between bunches
  ]) : [exampleLastWork(), {}, true, [] as string[], {}, []]
  // Block 72: the bunches with a standing pair-out this year — what has gone out of each, and since when.
  const calving: Record<string, { total: number; since: string }> = {}
  for (const l of lots) { const t = pairedOut(moves, l.id); if (t) calving[l.id] = { total: t.total, since: t.since } }
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        {!user && <ExampleBanner />}
        <p className={EYEBROW}>Ranch · Cattle</p>
        <h1 className="mt-1 type-page-heading text-ink">Cattle</h1>
        <p className="mt-1 font-dm-sans text-[16px] text-secondary-ink">
          What you&rsquo;re running, by bunch. Values and comparisons are on <Link href="/markets" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2">Markets</Link>.
        </p>
        <HerdForm initialLots={lots} lastWork={lastWork} where={where} counts={counts} calving={calving} asOf={user ? asOf : ''} purposeSupported={purposeSupported} followed={followed} />
      </main>
    </>
  )
}
