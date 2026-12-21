import FirstRecordLine from '@/app/components/FirstRecordLine'
import type { Metadata } from 'next'
import LedgerStamp from '@/app/components/LedgerStamp'
import { ledgerThrough } from '@/lib/ledger-through'
import { Suspense } from 'react'
import { createServiceClient } from '@/lib/supabase'
import SiteHeader from '@/app/components/SiteHeaderServer'
import { computeLfpEligibility } from '@/lib/lfp-eligibility'
import { resolveDefaultGrazingWindow } from '@/lib/grazing-window'
import { lfpYears, type LfpYears } from '@/lib/lfp-year'
import { todayISO } from '@/lib/programDates'
import { pushedDay } from '@/lib/weather/check-clock'
import CountySelector from './components/CountySelector'
import DroughtCattleToggle from '@/app/components/DroughtCattleToggle'
import { DashboardViewProvider, DashboardViewPanels, VIEW_ORDER, type ViewParams } from './components/DashboardViews'
import {
  WeatherViewBody, HayViewBody, MarketsViewBody,
  ForecastPanelAsync, ForecastPanelSkeleton, RainfallPanelSkeleton,
  type CountyRow, type DroughtReading, type LfpFetchOutcome,
} from './components/ViewBodies'
import ShareButton from '@/app/components/ShareButton'
import { droughtSeverity } from '@/lib/drought-severity'
import WatchlistButton from './components/WatchlistButton'
// Lazy client islands (perf block, commit 4): the grazing-table picker and the
// recharts rainfall graph load in their own chunks on first mount — see the two
// loaders. Same pattern as RegionalMapLoader.
import { type OfficialMapRecord } from './components/OfficialMap'
import { getPrecipNormal, type PrecipNormalResult } from '@/lib/precip-normal'
import { getLocalForecast, getActiveAlerts, type LocalForecast, type ActiveAlert } from '@/lib/nws'
import { forecastPoint, type ForecastPoint } from '@/lib/weather/point'
import ConditionsStrip from './components/ConditionsStrip'
import { getOperationProfile } from '@/lib/operation-profile-service'
import { getUpcomingDeadlines, isDeadlineLoud, type UpcomingDeadlinesResult } from '@/lib/rma-deadline-service'
import DeadlineCountdownCard from './components/DeadlineCountdownCard'
import ProgramStatusRow, { deadlineQuietPreview } from './components/ProgramStatusRow'
import LfpAlertCard, { LfpAlertSkeleton } from './components/LfpAlertCard'
import LfpCard from './components/LfpCard'
import TodayHeadlines from '@/app/components/TodayHeadlines'
import LfpHero from './components/LfpHero'
import ProgramStatus from './components/ProgramStatusLoader'
import type { LfpEligibilityResult } from '@/lib/lfp-eligibility'
import { Heading } from '@/app/components/ui/Heading'
import ScrollToTop from './components/ScrollToTop'
import CountyBanner from '@/app/components/CountyBanner'
import JobsView, { JobsViewSkeleton } from './components/JobsView'
import { LiveJobCard } from './components/RanchNow'
import MoneyLine from './components/MoneyLine'
// The operation's own cards — moved here from /home (shell pass, commit 3).
import LogIt from './components/LogIt'
import RepeatLastFeeding from './components/RepeatLastFeeding'
import CalvingToday from './components/CalvingToday'
import WaterWatch from './components/WaterWatch'
import ProgramAlertsAsync from './components/ProgramAlertsAsync'
import { cropsToStringArray } from '@/lib/program-alerts'
import { createClient } from '@/lib/supabase-server'
import MorningPage from '@/app/components/morning/MorningPage'
import MorningCountyControl from '@/app/components/morning/MorningCountyControl'
import MorningOpen from '@/app/components/morning/MorningOpen'
import ShippedLine from '@/app/components/ShippedLine'
import { MorningPublic, MorningPlaceSection } from '@/app/components/morning/sections'
import { resolvePublicCounty, hasSessionCookie, type ResolvedCounty } from '@/lib/morning/county'
import { getHomeCountyFips } from '@/lib/concierge-service'
import { getRanch } from '@/lib/ranch-membership'
import type { Lot } from '@/lib/herd'
import { flagEnabled } from '@/lib/flags'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

// Opening the dashboard to a logged-in user's Home (or most-recent saved) county
// when the URL has no ?fips is handled in middleware.ts — the middleware holds the
// authoritative, refreshed session, so it can redirect the document request
// reliably (a Server Component can't refresh the rotating auth cookie, so a
// redirect() here would miss the document render). Brand-new users with neither
// fall through to the EmptyState below.

// Coerce the operation-profile `crops` jsonb into a clean string[] for deadline
// filtering. Only a plain array of strings is trusted; any other shape (object array,
// null, etc.) → null, which the deadline service reads as "show all". Never throws on
// an unexpected jsonb shape.
// The operation's county for the orientation line (layout, commit 2): name +
// state + fips, nothing more — read once, shared with the herd-anchor chain.
interface HomeCounty { fips: string; name: string; state: string }

// ─── LFP: ONE card per screen (shell pass, commit 6) ────────────────────────────
// Awaits the shared lfpPromise (computed once) and renders the single LFP card in
// the always-on stack: the summary is the LfpAlertCard body — triggered /
// pending / building / no-trigger / unavailable, real engine values, no dollar —
// visible without a tap in EVERY state (the quiet no-trigger line no longer
// hides in the Program status row); the detail (LfpHero: path to payment,
// payout schedule, estimate, FSA guidance; ProgramStatus: calculator, tier
// ladder, prior year, CCC-853) expands on one tap. The prior-year comparison
// rides its own promise (5 cached USDM calls, keyed by release date) that
// nothing awaits until this card streams. Unavailable → summary only.
async function LfpCardAsync({
  dataPromise,
  priorYearPromise,
  countyName,
  fips,
  years,
}: {
  dataPromise: Promise<LfpFetchOutcome>
  priorYearPromise: Promise<LfpEligibilityResult | null>   // the other loss year's (Block 61)
  countyName: string
  fips: string
  years: LfpYears
}) {
  const res = await dataPromise
  const eligibility = res.ok ? res.result : null
  const unavailable = !res.ok
  const official = !!eligibility && eligibility.enforcement === 'officially_eligible'
  const priorYear = eligibility ? await priorYearPromise : null
  return (
    <LfpCard
      highlight={official}
      summary={<LfpAlertCard eligibility={eligibility} unavailable={unavailable} countyName={countyName} year={years.lead} embedded />}
      detail={eligibility ? (
        <>
          <LfpHero eligibility={eligibility} countyName={countyName} year={years.lead} today={years.today} />
          <div id="eligibility-math" className="scroll-mt-24">
            <ProgramStatus
              eligibility={eligibility}
              otherYearEligibility={priorYear}
              years={years}
              fips={fips}
              countyName={countyName}
            />
          </div>
        </>
      ) : null}
    />
  )
}

// The quiet Program status row now carries ONLY far-out deadlines (the LFP line
// lives in the card above, in every state). Nothing quiet ⇒ nothing rendered.
function DeadlineQuietRow({ quietDeadline, countyName }: {
  quietDeadline: UpcomingDeadlinesResult | null
  countyName: string
}) {
  if (!quietDeadline) return null
  return (
    <ProgramStatusRow preview={deadlineQuietPreview(quietDeadline)}>
      <DeadlineCountdownCard result={quietDeadline} countyName={countyName} embedded />
    </ProgramStatusRow>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export async function countyMetadata({
  searchParams,
}: {
  searchParams: Promise<{ fips?: string }>
}): Promise<Metadata> {
  const { fips } = await searchParams
  // No county → the plain Dryline card from the same route (a PNG; the root
  // layout's SVG is not an image a crawler will draw).
  const plain: Metadata = {
    title: 'County Dashboard',
    openGraph: {
      type: 'website',
      siteName: 'Dryline',
      title: 'County Dashboard — Dryline',
      images: [{ url: '/dashboard/og', width: 1200, height: 630, alt: 'Dryline' }],
    },
    twitter: { card: 'summary_large_image', title: 'County Dashboard — Dryline', images: ['/dashboard/og'] },
  }
  if (!fips) return plain

  const db = createServiceClient()
  const { data } = await db
    .from('counties')
    .select('name, state')
    .eq('fips', fips)
    .single()

  if (!data) return plain

  const place = `${data.name}, ${data.state}`
  const title = `${place} — Drought & LFP Eligibility`
  const description = `Current drought conditions, LFP tier status, and estimated FSA payments for ${place}. Updated weekly from the U.S. Drought Monitor.`
  // A Route Handler: an opengraph-image file is never handed the query (Block 54).
  const ogImageUrl = `/dashboard/og?fips=${encodeURIComponent(fips)}`
  return {
    title,
    description,
    openGraph: {
      type: 'website',
      siteName: 'Dryline',
      title,
      description,
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: `${place} drought and LFP status` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  }
}

export type ShellRoute = 'county' | 'today' | 'markets' | 'weather' | 'programs'

// ─── The shell (Block 6A) ─────────────────────────────────────────────────────
// One component, four routes. 'county' is /dashboard?fips= — public information
// for everyone, county title, county selector, no private stack. 'today',
// 'markets', 'weather' are the private routes: a member is required, the county
// in play is the operation's home county (or ?fips= to look at another county's
// PUBLIC context — that never changes the ranch or the record), the view is fixed
// by the route, and the in-page view strip is gone (primary navigation carries
// it). The private stack renders on 'today' only.
export async function DashboardShell({
  searchParams,
  route,
}: {
  searchParams: Promise<{ fips?: string; gs?: string; ge?: string; pt?: string; view?: string; lot?: string }>
  route: ShellRoute
}) {
  const sp = await searchParams
  const { gs, ge, pt, view: viewParam } = sp
  // Block 61: the one day every program surface on this page is drawn for, and the
  // two LFP loss years it is about (lib/lfp-year.ts). Off production a check may push
  // the day (x-ranch-day, lib/weather/check-clock.ts); production ignores it.
  const lfpDay = (await pushedDay()) ?? todayISO()
  const years = lfpYears(lfpDay)
  const priv = route !== 'county'
  let fips = sp.fips
  // Block A: the member's client IS the request's client (one getUser, not
  // two), and the home county it read is kept so nothing below reads it again.
  let member: { id: string } | null = null
  let memberClient: Awaited<ReturnType<typeof createClient>> | null = null
  let homeFipsRead: string | null | undefined   // undefined = not read on this path
  if (priv) {
    // A member resolves the county silently from the home county (or the
    // ?fips= they chose to look at). One cookie read.
    const pre = await createClient()
    const { data: { user } } = await pre.auth.getUser()
    if (user) {
      member = user
      memberClient = pre
      if (!fips) { homeFipsRead = await getHomeCountyFips(user.id).catch(() => null); fips = homeFipsRead ?? undefined }
    } else if (route === 'today') {
      // Block 51 (ruling 2): signed out, Today is the morning page — weather,
      // cattle and news for the county it works out by itself. (Block 49 put
      // the Dry Creek example ranch here; it stays on the Ranch tab.)
      return <MorningPage fips={fips} path="/today" />
    } else {
      // Block 49 (R1): Markets, Weather and Programs are public. Signed out the
      // county is the one asked for, else the one this phone remembers (the
      // county cookie the picker and "Near me" write), else — Block 51, ruling
      // 1 — the one nearest the network's location; none → the picker.
      if (!fips) fips = (await resolvePublicCounty())?.county.fips
    }
  } else if (!fips && !(await hasSessionCookie())) {
    // Block 51 (ruling 1): a signed-out phone on bare /dashboard ("Check my
    // county") gets its county the same silent way — the picker and "Select a
    // county to begin" are only for a phone nothing could be worked out for.
    // /dashboard?fips= is untouched: a county asked for is the county shown.
    fips = (await resolvePublicCounty())?.county.fips
  }
  // Block A — TODAY PAINTS THE RANCH FIRST. Nothing outside the ranch's own
  // records is read before this render returns: no national map, no operation
  // profile and its bunches (Markets' anchor), no drought rows, deadlines or
  // program alerts, and none of the five upstream services (ACIS, NWS twice,
  // USDM twice) that only Weather and the county page read. What Today shows
  // of those streams in behind its own boundary, or is not started at all.
  const today = priv && route === 'today'
  // Block 48 (R3): Today no longer paints "Put Dryline on your home screen" on
  // a first load. The ask is InstallNudge's, in the root layout, after
  // something useful has happened on the phone; the line under Help on
  // Account stays for anyone who goes looking.
  // Block B: Markets is the ranch's numbers too. The county's and the programs'
  // reads — the national map, drought rows, deadlines, and the five upstream
  // services — belong to Weather, Programs and the public county page; a
  // private Today or Markets starts none of them.
  const needsCounty = !priv || route === 'weather' || route === 'programs'
  // My Operation defaults to the TODAY view (internal key 'news' — kept so deep
  // links, the heavy-fetch gates, and the middleware redirect stay untouched; same
  // deliberate label↔key mismatch as 'drought'/"Weather"). Jobs via &view=jobs
  // (replaced Activity 2026-08-09 — stale ?view=activity deep links parse here
  // too, its successor view), Weather via &view=drought, Markets via
  // &view=markets. With the marketplace flagged off, ?view=hay (stale deep
  // links, share cards) falls back to Today.
  const view: 'news' | 'jobs' | 'drought' | 'hay' | 'markets' =
    route === 'today' ? 'news'
      : route === 'markets' ? 'markets'
        : route === 'weather' || route === 'programs' ? 'drought'
          : viewParam === 'jobs' || viewParam === 'activity' ? 'jobs'
            : viewParam === 'drought' ? 'drought'
              : viewParam === 'hay' && flagEnabled('marketplace') ? 'hay'
                : viewParam === 'markets' ? 'markets'
                  : 'news'
  const db = createServiceClient()
  // ONE cookie-bound client and ONE auth.getUser() for the whole request. Every
  // consumer below (operation profile, herd anchor's RLS read, own-ground places,
  // the Jobs view gate, rain by place) takes this client/user instead of minting
  // its own and paying the auth round-trip again. Signed out → user null → each
  // of them degrades exactly as before. The session itself is refreshed by
  // middleware; this is a read.
  const supabase = memberClient ?? await createClient()

  // ── Head reads, in parallel: national map · county · session+profile ────────
  // These are independent of one another. The profile is chained on the user
  // (it can't start before getUser resolves) but runs alongside the two
  // service-role reads. Auth is only resolved when a county is in play — a bare
  // /dashboard never needed it and still doesn't.
  const [{ data: nationalMapRow }, countyRes, session] = await Promise.all([
    // The national map is Weather's; Today never shows it.
    !needsCounty ? Promise.resolve({ data: null }) : db
      .from('official_maps')
      .select('id, map_type, scope, release_date, image_url, source_url')
      .eq('map_type', 'usdm_national')
      .is('scope', null)
      .order('release_date', { ascending: false })
      .limit(1)
      .maybeSingle(),
    fips
      ? db.from('counties').select('id, fips, name, state, lat, lon').eq('fips', fips).single()
      : Promise.resolve(null),
    // The session resolves county or not (Block 2): a member with no home
    // county lands on the bare dashboard and must still get their ledger.
    // Without a session cookie getUser is a local no-op, so the public
    // no-county page pays nothing. A private route already has its member.
    (async () => {
      const user = member ?? (await supabase.auth.getUser()).data.user
      // Profile and ranch (the outfit's name, flow commit 2) side by side —
      // both need only the user; neither waits on the other. The profile and
      // its bunches are Markets' and the deadlines'; Today reads neither.
      const [profileResult, ranch] = await Promise.all([
        today ? Promise.resolve({ status: 'unauthenticated' as const }) : getOperationProfile({ supabase, user }),
        user ? getRanch(supabase, user.id).catch(() => null) : Promise.resolve(null),
      ])
      return { user, profileResult, ranch }
    })().catch(() => ({ user: null, profileResult: { status: 'unauthenticated' as const }, ranch: null })),
  ])

  const nationalMap = nationalMapRow as OfficialMapRecord | null
  const user = session.user
  // Block 32: what THIS render read, taken before any ledger card below starts its own read.
  const through = priv && route === 'today' && user ? await ledgerThrough(supabase) : null
  // The operation's name leads the page when the signed-in person's ranch has
  // one; a blank name is no name (the county stays the subject, exactly as for
  // a signed-out visitor). Never a placeholder.
  const ranchName = session.ranch?.name || null
  const profileResult = session.profileResult

  // ── County lookup ────────────────────────────────────────────────────────────
  const selectedCounty: CountyRow | null = countyRes ? (countyRes.data as CountyRow | null) : null

  // Block 51 — the county the three public sections at the top of a signed-in
  // Today are for. The county in play when there is one (the ranch's home
  // county, or one asked for); with no home county, the phone's remembered
  // county or the network's location. It never becomes the page's county:
  // everything below the three sections is exactly what it was.
  const morning: ResolvedCounty | null = !(today && user) ? null
    : selectedCounty ? { county: selectedCounty, source: sp.fips ? 'asked' : 'home', near: null }
      : await resolvePublicCounty()

  // ── Ranch view data (only when a county is selected) ─────────────────────────
  let latest: DroughtReading | null                 = null

  // Rainfall (ACIS) is held as a PROMISE and resolved behind a <Suspense> boundary in
  // the chrome (RainfallPanelAsync below) so it NEVER blocks the page's server render —
  // the feed and Latest Reading paint immediately; the rainfall panel streams in. The
  // call still starts here (concurrent with the cheap `latest` query). A rejection
  // degrades to the honest 'data_unavailable' state — never a crash, never a false
  // deficit. getPrecipNormal owns its own 9s deadline / 24h cache / honest-failure.
  // Block A/B: none of the three starts on Today or Markets — neither reads them,
  // and a promise nobody awaits is still a request the server makes.
  const precipPromise: Promise<PrecipNormalResult> = selectedCounty && needsCounty
    ? getPrecipNormal(selectedCounty.fips, selectedCounty.lat, selectedCounty.lon)
        .catch(() => 'data_unavailable' as const)
    : Promise.resolve(null)

  // The home county is read ONCE per request (layout, commit 2): the forecast's
  // point, the herd anchor chain and the orientation line share it. Signed out → null, no read.
  const homeFipsPromise: Promise<string | null> = homeFipsRead !== undefined
    ? Promise.resolve(homeFipsRead)   // already read above for this member
    : user
      ? getHomeCountyFips(user.id).catch(() => null)
      : Promise.resolve(null)
  // 7-day NWS forecast — same streamed-behind-Suspense pattern. Started here (concurrent
  // with the cheap reads); resolved in ForecastPanelAsync. A rejection degrades to null →
  // honest "temporarily unavailable". Block 74: the point is the ranch's own spot when a
  // signed-in ranch has one and this is its county; otherwise the county centre
  // (lib/weather/point.ts). The point rides beside the forecast so each surface says which.
  const pointPromise: Promise<ForecastPoint | null> = selectedCounty && needsCounty
    ? forecastPoint({ county: selectedCounty, supabase: user ? supabase : null, userId: user?.id ?? null, homeFips: homeFipsPromise }).catch(() => null)
    : Promise.resolve(null)
  const forecastPromise: Promise<LocalForecast | null> =
    selectedCounty && needsCounty
      ? pointPromise.then(p => (p ? getLocalForecast(p.lat, p.lon) : null)).catch(() => null)
      : Promise.resolve(null)
  // Block 7 (Part 2): active NWS warnings for the county center — first on Weather when present.
  const alertsPromise: Promise<ActiveAlert[] | null> =
    selectedCounty && needsCounty && selectedCounty.lat != null && selectedCounty.lon != null
      ? getActiveAlerts(selectedCounty.lat, selectedCounty.lon).catch(() => null)
      : Promise.resolve(null)

  // Insurance deadline countdown — shown for EVERY selected county in EVERY view (it
  // serves all producers, farmers included, so it is not gated behind the view toggle).
  // Crops come from the signed-in user's operation profile when present; a missing
  // profile or a crops jsonb that isn't a clean string array → null → show all county/
  // state deadlines.
  let deadlineResult: UpcomingDeadlinesResult = { status: 'none' }
  // The herd-value anchor is no longer computed here (views2, commit 2): the
  // Markets body owns it, on both of its render paths, and nothing on Today
  // reads it. The head keeps only what Today shows.
  // The signed-in person's home county — the operation's county — for the
  // orientation line under the ranch name. Null signed out or when none is set.
  let homeCounty: HomeCounty | null = null
  // The profile's lots — an input the eager Markets body needs for its herd
  // anchor (views2, commit 2: the anchor chain itself left this head; nothing
  // on Today reads it any more).
  let lots: Lot[] = []
  let followed: string[] = []   // Block 40 — the bunches Markets prices
  if (selectedCounty) {
    const crops = profileResult.status === 'ok' ? cropsToStringArray(profileResult.profile.crops) : null
    const herd = profileResult.status === 'ok' ? (profileResult.profile.herd as { lots?: Lot[]; followed?: string[] } | null) : null
    lots = Array.isArray(herd?.lots) ? herd!.lots : []
    followed = Array.isArray(herd?.followed) ? herd!.followed : []

    // Second parallel stage — the three reads that need the county but not each
    // other: the cheap latest reading (drives the shared Share label + heading and
    // the Latest Reading chrome card, independent of which view is open), the
    // deadlines, and the herd-anchor chain. Only the chain is serial, and only
    // because the anchor genuinely needs the profile's lots + home county first.
    const [{ data: latestRow }, deadlineRes, home] = await Promise.all([
      // Drought rows and deadlines are the county's and the programs'. On Today
      // only the change-only alerts read them, inside their own boundary.
      !needsCounty ? Promise.resolve({ data: [] }) : db
        .from('drought_data')
        .select('week_date, d0, d1, d2, d3, d4')
        .eq('county_id', selectedCounty.id)
        .order('week_date', { ascending: false })
        // Block 7.9 — TWO readings, not one. The change alert needs the week
        // before to know whether anything changed at all; one extra row on an
        // indexed read, no extra round trip.
        .limit(2),
      !needsCounty ? Promise.resolve<UpcomingDeadlinesResult>({ status: 'none' }) : getUpcomingDeadlines(selectedCounty.fips, crops, lfpDay),
      // The operation's county for the orientation line. When it's the county in
      // view the row is already here; only a DIFFERENT home county costs a read
      // (one indexed fips lookup, chained on the fips, concurrent with the rest).
      homeFipsPromise.then(async (hf): Promise<HomeCounty | null> => {
        if (!hf) return null
        if (hf === selectedCounty.fips) return { fips: selectedCounty.fips, name: selectedCounty.name, state: selectedCounty.state }
        const { data } = await db.from('counties').select('fips, name, state').eq('fips', hf).maybeSingle()
        return (data as HomeCounty | null) ?? null
      }).catch(() => null),
    ])
    const readings = (latestRow ?? []) as DroughtReading[]
    latest = readings[0] ?? null
    deadlineResult = deadlineRes
    homeCounty = home
  }

  // LFP eligibility — HOISTED to the always-run path (was Drought-only) so the LFP alert
  // can show in EVERY view. Held as a PROMISE, not awaited here: it streams behind a
  // <Suspense> boundary (LfpAlertAsync) so the slow USDM consecutive-weeks fetch never
  // blocks the news/page paint. Resolves to a tagged outcome so an outage/timeout
  // degrades honestly. The Drought view's Promise.all below consumes this SAME promise,
  // so eligibility is computed ONCE and shared by the alert and the hero.
  const lfpPromise: Promise<LfpFetchOutcome> = selectedCounty && needsCounty
    ? computeLfpEligibility(selectedCounty.fips, (() => {
        if (gs && ge) return { grazingPeriod: { startDate: gs, endDate: ge }, today: lfpDay }
        return { grazingPeriod: resolveDefaultGrazingWindow(selectedCounty.fips, pt, years.lead.lossYear), today: lfpDay }
      })())
        .then(result => ({ ok: true as const, result }))
        .catch(() => ({ ok: false as const }))
    : Promise.resolve({ ok: false as const })

  // ── Change-only program alerts (Block 7.9) ────────────────────────────────
  // Today only, signed in only. Block A: they read drought rows, the weekly
  // LFP snapshots, the deadlines and the dismissals — the programs' records,
  // not the ranch's — so they stream in behind their own boundary
  // (ProgramAlertsAsync) and never hold the first paint.

  // The OTHER loss year (same forage period): the year just closed, or — while last
  // year can still be applied for — the new year that has barely begun. Which is
  // which is lib/lfp-year.ts's answer, never the calendar's. Started here, awaited only inside LfpCardAsync once the current
  // year resolves — five USDM calls behind unstable_cache (keyed by release date),
  // a cache hit after the first load. Used to run inside the Weather body only.
  const priorYearPromise: Promise<LfpEligibilityResult | null> = selectedCounty && needsCounty
    ? computeLfpEligibility(
        selectedCounty.fips,
        { grazingPeriod: resolveDefaultGrazingWindow(selectedCounty.fips, pt, years.other.lossYear), today: lfpDay },
      ).catch(() => null)
    : Promise.resolve(null)





  // What the deferred bodies depend on from the URL — passed to the client
  // panels (and back to the server action on first activation), and keyed on so
  // a param change never shows a body built for the old params.
  const viewParams: ViewParams = { fips: selectedCounty?.fips ?? '', gs, ge, pt }
  const viewParamsKey = `${viewParams.fips}|${gs ?? ''}|${ge ?? ''}|${pt ?? ''}`

  // Public, neighborly drought descriptor for the Share affordance (no money/PII).
  const shareDrought = droughtSeverity(latest)

  return (
    <div className="min-h-screen bg-cream">

      {/* No county in the header centre (flow, commit 2): it was a third copy
          of the fact the orientation bar and the selector already carry. */}
      <SiteHeader below={morning ? (
        <MorningCountyControl name={morning.county.name} state={morning.county.state} near={morning.near} guessed={morning.source === 'ip'} basePath="/today" />
      ) : null} />

      {/* Phase A2 — ONE column. Every element of the page shares this spine: the
          county control, the heading, the tabs, and every section. Nothing on the
          page is wider; an element that needs more width is the wrong element. */}
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        <ScrollToTop />
        {priv && route === 'today' && user && <LedgerStamp through={through} />}
        {/* Block 52 — SIGNED-IN TODAY IS FIVE THINGS: your place with the repeat
            feeding under it, weather, cattle, news, and Record (the pill; its
            save strip stays in the flow under the repeat). Above them, only what
            is true this minute: a machine working, and one line for money that
            needs action. Neither holds space — most mornings neither is there.
            Everything else Today used to carry is under Ranch or Weather ›
            Programs. Each box holds its height while it streams, so the Repeat
            button does not move. */}
        {today && user && (
          <div className="mb-4 space-y-3 lg:col-start-1" data-audit="morning-top" data-county-source={morning?.source ?? 'none'}>
            <h1 className="sr-only">Today</h1>
            {/* Block 62 (ruling 4): one line for a person who has recorded nothing; gone at his first record. */}
            <Suspense fallback={null}><FirstRecordLine supabase={supabase} userId={user.id} /></Suspense>
            <Suspense fallback={null}><LiveJobCard /></Suspense>
            {selectedCounty && (
              <Suspense fallback={null}>
                <MoneyLine countyId={selectedCounty.id} fips={selectedCounty.fips} countyName={selectedCounty.name} userId={user.id} />
              </Suspense>
            )}
            {/* Block 60: water that is not OK, for the whole ranch, until someone records OK there. */}
            <Suspense fallback={null}><WaterWatch supabase={supabase} userId={user.id} /></Suspense>
            <MorningPlaceSection supabase={supabase} />
            {/* Block 66 (carried in): the order here is fixed — water that is not OK, your place, then the feeding
                rows (the usual, or the repeat row) with the "Still right?" line at their top, and only then weather,
                cattle and news. The fast tier reads this order as painted. */}
            {/* Block 56C: "You asked for this. It's in." — to the person who sent the message only, in the page and
                directly above the feeding rows. It holds no space; most mornings it is not there. */}
            <ShippedLine />
            {/* The floor is measured (Block 7.7): a repeat card renders 232 px at 390 and 253 at 320. */}
            <Suspense fallback={<div className="min-h-[248px]" aria-hidden />}>
              <RepeatLastFeeding supabase={supabase} userId={user.id} />
            </Suspense>
            {/* Block 72: one row per bunch with a pair-out in the last fourteen days, below the feeding rows. Most of the year it is not there. */}
            <Suspense fallback={null}><CalvingToday supabase={supabase} userId={user.id} /></Suspense>
            <LogIt sheet={false} />
            {morning && <MorningPublic county={morning.county} own={morning.source === 'home'} ranch={{ supabase, userId: user.id }} />}
            <MorningOpen signedIn />
          </div>
        )}
        {/* Block 6B — one short first-visit banner on the public county page; the county data stays first. */}
        {!priv && !user && selectedCounty && <CountyBanner />}

        {/* ── County selector (flow, commit 4) ──────────────────────────────────
               The public county page's whole job is picking a county, so signed
               out it stays here, the page's main control. Signed in with a county
               it leaves this slot — the operation is the subject — and lives in
               the Weather view as "change the county you're looking at". The one
               dependency: a signed-in person with NO county (bare /dashboard,
               no home county) still needs a way to one, so it stays here for
               them too, above the EmptyState that points at it. */}
        {/* Block 49: signed out, Markets and Weather keep the picker at the top — it is how the county changes with no account. */}
        {/* Block 51: on Today the county is the header's control; the picker stays here only when no county could be worked out. */}
        {(!priv || !selectedCounty || !user) && !(today && morning) && (
          <section className="mb-6" aria-label="County">
            <CountySelector selectedCounty={selectedCounty} basePath={priv ? `/${route === 'programs' ? 'weather/programs' : route}` : '/dashboard'} />
          </section>
        )}

        {/* ── National view (no county selected) ───────────────────────────── */}
        {!fips && !(priv && route === 'today') && <EmptyState signedIn={!!user} />}

        {fips && !selectedCounty && (
          <p className="text-[16px] text-secondary-ink font-dm-sans">
            County not found for FIPS {fips}.
          </p>
        )}

        {/* ── Ranch view (county selected) ───────────────────────── */}
        {/* Block 52: signed-in Today ends with the news. The county body below is the public
            county page's, and Markets', Weather's and Programs'. */}
        {selectedCounty && !today && (
          <>
          <div className="pb-16 space-y-4 lg:col-start-1">
            <DashboardViewProvider initial={view}>

            {/* ── B1: compact orientation bar — WHICH county, before any money or market
                   read. One slim row shared across all views: county + FIPS left, the same
                   Share / Home / Watchlist controls (identical props and handlers) right.
                   Relocated from below the herd block; CountySelector above is untouched. ── */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              {/* Semantic h1 (the page's only heading — public county pages are the SEO
                  surface) at the compact text-lg size; !important beats the level-1 scale. */}
              {/* Block 11 (11.8): THE OUTFIT IS NAMED ON TODAY, ONCE. This block
                  — the ranch's name, "Operation · Petroleum County, MT", and
                  Share — rendered identically on Today, Weather, Markets and
                  Programs, above three pages that already own an h1 of their
                  own ("Weather · …", "Markets", "Programs · …"). A man who has
                  just tapped Weather does not need to be told whose ranch it
                  is; the header says so on every page in the app already.
                  Signed out is untouched: the county page's only heading is
                  here, and so is the Share that the public funnel runs on. */}
              {priv && (ranchName || !user) ? null : (
                <Heading level={1} className="!text-lg !leading-snug">
                  {selectedCounty.name}, {selectedCounty.state}
                </Heading>
              )}
              <div className="flex items-center gap-2">
                {/* Block 11 (11.8): Share moves to Account for a signed-in
                    person. It stays here signed out, because a public county
                    page has no Account to move it to and the sharing funnel
                    is the whole point of that page. */}
                {!user && (
                  <ShareButton
                    fips={selectedCounty.fips}
                    countyLabel={`${selectedCounty.name}, ${selectedCounty.state}`}
                    droughtLabel={shareDrought.level != null ? shareDrought.label : null}
                    surface="dashboard"
                  />
                )}
                {/* Set Home and Watch left this bar for the Weather view, beside
                    the county selector, where changing counties already lives
                    (layout, commit 2): signed in, the bar is the operation + Share.
                    Signed out is unchanged — the Watch slot is the sign-in prompt
                    it always was. */}
                {!user && (
                  <WatchlistButton
                    countyId={selectedCounty.id}
                    countyName={selectedCounty.name}
                  />
                )}
              </div>
            </div>

            {/* Peer-view tabs — Today · Markets · Weather · Jobs — directly under the
                orientation bar (flow, commit 3): everything county- and herd-scoped
                now sits BELOW them, inside a view. A tap is client state
                (DashboardViewProvider above), not a navigation. */}
            {!priv && <DroughtCattleToggle />}

            {/* The view bodies. Mount policy (perf block, commit 5): Today is
                always in the first-load HTML (it's the default and cheap: today's
                sessions, the forecast the strip already started, the news hook);
                the URL's active view, if not Today, renders eagerly too so a cold
                ?view=drought lands on Weather with the body present. Every OTHER
                body neither renders nor fetches until first activated — the
                client asks a server action for it once, then keeps it mounted
                (hidden, not unmounted), so switching back is instant and free.

                Today (key 'news' — see the parse note above) — the daily-use floor:
                7-day forecast carousel + the 3-headline news hook. The carousel reuses
                the SAME already-started forecastPromise the ConditionsStrip streams
                from (zero new fetches). The hook is the ENTIRE news surface now — the
                old full MarketsNews feed is parked.

                Jobs — derived work sessions (the view that replaced Activity).
                Signed-out gets the honest private-ledger gate — the dashboard stays
                public, the ledger doesn't. Weather / Markets — see ViewBodies.tsx.

                key= the URL params the bodies depend on: a new fips / grazing window
                remounts the panels, so a deferred body is never shown for stale
                params (the eager ones arrive fresh as props anyway). */}
            <DashboardViewPanels
              key={viewParamsKey}
              params={viewParams}
              order={VIEW_ORDER}
              eager={{
                ...(priv ? {} : { news: (
                  <>
                    {/* The public county page (Block 52: signed-in Today left this
                        body — it is the five things at the top of the shell, and
                        the cards it used to carry are under Ranch and Weather ›
                        Programs). A drought-and-program tool, and the signed-out
                        funnel depends on these leading it. */}
                    <Suspense fallback={<LfpAlertSkeleton />}>
                      <LfpCardAsync
                        dataPromise={lfpPromise}
                        priorYearPromise={priorYearPromise}
                        countyName={selectedCounty.name}
                        fips={selectedCounty.fips}
                        years={years}
                      />
                    </Suspense>
                    {isDeadlineLoud(deadlineResult) && (
                      <DeadlineCountdownCard result={deadlineResult} countyName={selectedCounty.name} />
                    )}
                    <DeadlineQuietRow
                      countyName={selectedCounty.name}
                      quietDeadline={isDeadlineLoud(deadlineResult) ? null : deadlineResult}
                    />

                    {/* Condition strips — drought chip + today's forecast, then the 7-day carousel. */}
                    <ConditionsStrip reading={latest} fips={selectedCounty.fips} />
                    <div>
                      <p className={`${EYEBROW} mb-3`}>7-day forecast</p>
                      <Suspense fallback={<ForecastPanelSkeleton />}>
                        <ForecastPanelAsync dataPromise={forecastPromise} pointPromise={pointPromise} />
                      </Suspense>
                    </div>

                    {/* Block 16 (ruling 1) / 51b (ruling 2): the headlines card, last,
                        on the public county page only. Signed-in Today carries its
                        three headlines in the News section. */}
                    <div className="mt-8 min-h-[360px]" data-audit="today-headlines">
                      <TodayHeadlines fips={selectedCounty.fips} />
                    </div>
                  </>
                ) }),
                ...(view === 'jobs'
                  ? { jobs: (
                      <Suspense fallback={<JobsViewSkeleton />}>
                        <JobsView user={user} />
                      </Suspense>
                    ) }
                  : {}),
                ...(view === 'drought'
                  ? { drought: (
                      <Suspense fallback={<RainfallPanelSkeleton />}>
                        <WeatherViewBody
                          selectedCounty={selectedCounty}
                          latest={latest}
                          nationalMap={nationalMap}
                          user={user}
                          lfpPromise={lfpPromise}
                          precipPromise={precipPromise}
                          forecastPromise={forecastPromise}
                          pointPromise={pointPromise}
                          alertsPromise={alertsPromise}
                          titled={route === 'weather'}
                          only={route === 'programs' ? 'programs' : null}
                          programs={route === 'weather' || route === 'programs' ? (
                            <>
                              {/* Block 52: the change alerts left Today for here — the cards, each
                                  with its Seen it. Today keeps one line that links to this page. */}
                              {route === 'programs' && user && (
                                <Suspense fallback={null}>
                                  <ProgramAlertsAsync countyId={selectedCounty.id} fips={selectedCounty.fips} countyName={selectedCounty.name} userId={user.id} link={false} />
                                </Suspense>
                              )}
                              <Suspense fallback={<LfpAlertSkeleton />}>
                                <LfpCardAsync
                                  dataPromise={lfpPromise}
                                  priorYearPromise={priorYearPromise}
                                  countyName={selectedCounty.name}
                                  fips={selectedCounty.fips}
                                  years={years}
                                />
                              </Suspense>
                              {isDeadlineLoud(deadlineResult)
                                ? <DeadlineCountdownCard result={deadlineResult} countyName={selectedCounty.name} />
                                : <DeadlineQuietRow countyName={selectedCounty.name} quietDeadline={deadlineResult} />}
                            </>
                          ) : null}
                        />
                      </Suspense>
                    ) }
                  : {}),
                ...(view === 'hay'
                  ? { hay: (
                      <Suspense fallback={null}>
                        <HayViewBody selectedCounty={selectedCounty} />
                      </Suspense>
                    ) }
                  : {}),
                ...(view === 'markets'
                  ? { markets: (
                      <Suspense fallback={<JobsViewSkeleton />}>
                        <MarketsViewBody selectedCounty={selectedCounty} lots={lots} followed={followed} signedIn={!!user} homeFips={homeCounty?.fips ?? null} supabase={supabase} sellBarn={profileResult.status === 'ok' ? profileResult.profile.sell_barn_slug ?? null : null}  ranchId={profileResult.status === 'ok' ? profileResult.profile.ranch_id ?? null : null} selectedLotId={sp.lot ?? null} titled={route === 'markets'} />
                      </Suspense>
                    ) }
                  : {}),
              }}
              fallbacks={{
                jobs: <JobsViewSkeleton />,
                drought: <RainfallPanelSkeleton />,
                markets: <JobsViewSkeleton />,
              }}
            />

            </DashboardViewProvider>

          </div>
          {/* Today's strips (Block 6A): conditions (weather only), then programs — LFP as one
              quiet line with its details one tap away. One column on a phone, below the
              record; a right column on desktop (the shell is 1,160 px wide there). */}
          {/* Block 7.7/7.8 — the Today strips are GONE. This aside still carried
              the drought chip (ConditionsStrip) and the program deadline row
              (DeadlineQuietRow) after the LFP card had already moved, which is
              two of the three things the order takes off Today. Both live in
              Weather now: the drought reading in the county-drought card, the
              deadline in Weather → Programs, where it names its program. It
              was also the last big late-arriving block on the page and half of
              the remaining layout shift. */}
          </>
        )}
      </main>
    </div>
  )
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-forest-green/8 mx-auto">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-secondary-ink">
          <circle cx="11" cy="11" r="8"/>
          <path d="m21 21-4.35-4.35"/>
        </svg>
      </div>
      <Heading level={3}>
        {signedIn ? 'Pick a county for the county tools' : 'Select a county to begin'}
      </Heading>
    </div>
  )
}
