import Link from 'next/link'
import SiteHeader from '@/app/components/SiteHeaderServer'
import CountySelector from '@/app/dashboard/components/CountySelector'
import { countyLabel } from '@/lib/county-label'
import { resolvePublicCounty } from '@/lib/morning/county'
import MorningCountyControl from './MorningCountyControl'
import MorningOpen from './MorningOpen'
import { MorningPublic } from './sections'

// ─── The morning page, signed out (Block 51, ruling 2) ───────────────────────
// The front door: `/`, and `/today` and `/start` for a phone with no session.
// Weather, cattle and news for the county the page worked out by itself — the
// one asked for, the one this phone remembers, or the one nearest the
// network's location — with zero taps and no sign-in. The search box shows
// only when every one of those came up empty.
//
// The Dry Creek example ranch is not here any more; it stays on the Ranch tab.
export default async function MorningPage({ fips, path }: { fips?: string | null; path: '/' | '/today' }) {
  const resolved = await resolvePublicCounty(fips)
  const county = resolved?.county ?? null
  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader below={county && resolved ? (
        <MorningCountyControl name={county.name} state={county.state} near={resolved.near} guessed={resolved.source === 'ip'} basePath={path} />
      ) : null} />
      <main className="mx-auto max-w-2xl px-4 py-3 sm:px-5" data-audit="morning" data-county-source={resolved?.source ?? 'none'}>
        <h1 className="sr-only">{county ? `Weather, cattle prices and news for ${countyLabel(county.name)}, ${county.state}` : 'Weather, cattle prices and news'}</h1>
        {/* Block 67: the free tool, once, first on the page — no card. */}
        <p className="-mt-2 mb-1 font-dm-sans text-[17px] text-ink" data-audit="morning-runout">
          <Link href="/runout" className="inline-flex min-h-[48px] items-center font-semibold text-forest-green underline underline-offset-2">See how long your hay will last</Link>. Two numbers, no sign-up.
        </p>
        {county ? <MorningPublic county={county} /> : (
          <section aria-label="County" data-audit="morning-search">
            <CountySelector selectedCounty={null} basePath={path} />
          </section>
        )}
        <p className="mt-3 font-dm-sans text-[17px] text-ink" data-audit="morning-own-record">
          <Link href="/pilot" className="inline-flex min-h-[48px] items-center font-semibold text-forest-green underline underline-offset-2">Keep your own record</Link>
        </p>
        <MorningOpen signedIn={false} />
      </main>
    </div>
  )
}
