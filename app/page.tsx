import type { Metadata } from 'next'
import MorningPage from '@/app/components/morning/MorningPage'

// ─── / — the morning page (Block 51, ruling 2) ────────────────────────────────
// The front door is weather, cattle prices and news for the county the page
// works out by itself — no tap, no sign-in. Signed-in people are redirected by
// middleware.ts (bare / → /today, where the same three sections sit under the
// ranch's own numbers), so this renders for anonymous visitors, and for anyone
// who opens /?fips=… — a share link, or a county picked from the header.
//
// The pilot pitch that used to live here is /pilot, unchanged.

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: {
    absolute: 'Dryline — Weather, cattle prices and news for your county',
  },
  description: "This morning's weather, the nearest sale barn's latest cattle prices, and cattle-country headlines for your county. No account needed.",
}

export default async function Home({ searchParams }: { searchParams: Promise<{ fips?: string }> }) {
  const { fips } = await searchParams
  return <MorningPage fips={fips} path="/" />
}
