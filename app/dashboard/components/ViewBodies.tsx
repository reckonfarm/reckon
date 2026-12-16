import { Suspense, type ReactNode } from 'react'
import WeatherReads from './WeatherReads'
import Link from 'next/link'
import { createServiceClient } from '@/lib/supabase'
import { createClient } from '@/lib/supabase-server'
import { computeLfpEligibility, type LfpEligibilityResult } from '@/lib/lfp-eligibility'
import { resolveDefaultGrazingWindow } from '@/lib/grazing-window'
import { getPrecipNormal, type PrecipNormalResult } from '@/lib/precip-normal'
import { getLocalForecast, getActiveAlerts, type LocalForecast, type ActiveAlert } from '@/lib/nws'
import { timeoutSignal } from '@/lib/external-fetch'
import { ageNow, ageWords } from '@/lib/held'
import { HOLD as MORNING_HOLD, FORECAST_OLD_HOLDS } from '@/lib/morning/held'
import { estimatePayment } from '@/lib/lfp-payment'
import { deliveredCost, roadMiles, type DeliveredCost } from '@/lib/freight'
import { getOperationProfile } from '@/lib/operation-profile-service'
import { getLatestLrp, type LrpResult } from '@/lib/lrp-service'
import { getLocalAuctionRead, type LocalAuctionResult } from '@/lib/local-auction-service'
import { flagEnabled } from '@/lib/flags'
import { bunchLabel, type Lot } from '@/lib/herd'
import { getHerdAnchor } from '@/lib/herd-anchor'
import { resolveBarns } from '@/lib/barn-resolver'
import { getHomeCountyFips } from '@/lib/concierge-service'
import { PriceHistoryPanel, PriceProtectionPanel } from './HerdEstimatePanel'
import MarketComparisons from './MarketComparisons'
import type { MapListing } from '@/app/hay/map/HayMapClient'
import LfpEstimateNote from '@/app/components/LfpEstimateNote'
import { Card } from '@/app/components/ui/Card'
import CountySelector, { type County } from './CountySelector'
import HomeCountyButton from './HomeCountyButton'
import WatchlistButton from './WatchlistButton'
import { type OfficialMapRecord } from './OfficialMap'
import RegionalMapLoader from './RegionalMapLoader'
import type { OwnPlace, OwnDevice } from './RegionalMapClient'
import LatestReadingCard, { type DroughtHistoryWeek } from './LatestReadingCard'
import PrecipVsNormalPanel from './RainfallPanelLoader'
import LockedTeaser from '@/app/components/LockedTeaser'
import RainOnMyPlaces from './RainOnMyPlaces'
import ForecastPanel from './ForecastPanel'
import HayNearbyCards, { type NearbyHayCard } from './HayNearbyCards'
import HayMapLoader from './HayMapLoader'
import DashboardAccordion from './DashboardAccordion'
import LrpMarketsCard from './LrpMarketsCard'
import ReportedSale from './ReportedSale'
import { saleAge } from '@/lib/market-scope'
import Disclosure from '@/app/components/ui/Disclosure'
import ActiveWarningCard from './ActiveWarningCard'
import JobsView, { JobsViewSkeleton } from './JobsView'
import type { DashboardViewKey, ViewParams } from './DashboardViews'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import { signHayPhotosForRows } from '@/lib/hay-photos'
import SellBarnPicker from './SellBarnPicker'
import MarketsHistory from './MarketsHistory'
import FollowedBunches from './FollowedBunches'
import { followedLive } from '@/lib/herd-follow'

// ─── Dashboard view bodies — server components, one per peer view ─────────────
// Extracted from app/dashboard/page.tsx (perf block, commit 5) so the deferred
// loader (load-view.tsx, a server action) and the page can render the same
// bodies. The page renders Today always and the URL's active view eagerly;
// the other bodies are rendered here on first activation, with the same data
// gathering the page used to do for them — the reads simply start when the
// view is asked for instead of on every load.

// ─── USDM region lookup ───────────────────────────────────────────────────────

function getUsdmRegion(state: string): string {
  const lookup: Record<string, string> = {
    PR: 'caribbean', VI: 'caribbean',
    HI: 'pacific',
    AR: 'south', LA: 'south', TX: 'south', OK: 'south', MS: 'south',
    VA: 'southeast', WV: 'southeast', KY: 'southeast', TN: 'southeast',
    NC: 'southeast', SC: 'southeast', GA: 'southeast', AL: 'southeast', FL: 'southeast',
    ME: 'northeast', NH: 'northeast', VT: 'northeast', MA: 'northeast',
    RI: 'northeast', CT: 'northeast', NY: 'northeast', NJ: 'northeast',
    PA: 'northeast', DE: 'northeast', MD: 'northeast', DC: 'northeast',
    MO: 'midwest', IA: 'midwest', IL: 'midwest', IN: 'midwest',
    OH: 'midwest', MI: 'midwest', WI: 'midwest', MN: 'midwest',
    ND: 'high_plains', SD: 'high_plains', NE: 'high_plains', KS: 'high_plains',
    MT: 'west', WY: 'west', CO: 'west', UT: 'west', NV: 'west',
    CA: 'west', OR: 'west', WA: 'west', ID: 'west', AK: 'west',
    AZ: 'west', NM: 'west',
  }
  return lookup[state] ?? 'national'
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DroughtReading {
  week_date: string
  d0: number | null
  d1: number | null
  d2: number | null
  d3: number | null
  d4: number | null
}

export interface CountyRow extends County {
  lat: number | null
  lon: number | null
}

// ─── Sub-components (server-safe) ─────────────────────────────────────────────

// 6K: the Drought Monitor is VALID on a Tuesday and RELEASED that Thursday; the two
// dates are named apart wherever one shows (the map said Sep 3 while the status
// strip said the week of Sep 1 — both right, neither labeled).
export function usdmReleaseDate(validIso: string): string {
  const d = new Date(`${validIso.slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 2)
  return d.toISOString().slice(0, 10)
}
/** The three years of weekly drought history the Weather body asks USDM for, ending today. */
function droughtHistoryWindow(): { today: string; threeYearsAgo: string } {
  const now = Date.now()
  return { today: new Date(now).toISOString().slice(0, 10), threeYearsAgo: new Date(now - 3 * 365.25 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10) }
}

function formatDate(iso: string) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

// ─── Rainfall unit (streamed behind Suspense) ────────────────────────────────────
// The ACIS rainfall fetch can be slow on a cold cache, so it resolves INSIDE a Suspense
// boundary — the page shell, the news feed, and the Latest Reading card paint
// immediately while this streams in. RainfallPanelAsync awaits the precip promise
// server-side and hands the resolved value to the client PrecipVsNormalPanel, which
// renders every state honestly (data / no-station / 'data_unavailable' / null) — so a
// slow or failed ACIS shows skeleton → "temporarily unavailable", never a false zero.
export async function RainfallPanelAsync({
  dataPromise,
  countyName,
  sources = null,
}: {
  dataPromise: Promise<PrecipNormalResult>
  countyName: string
  sources?: React.ReactNode   // Block 7: the methodology paragraph, behind "Sources and calculation"
}) {
  const data = await dataPromise
  // Block 7 (Part 2): the summary IS the answer — this year's inches against the station normal,
  // what kind of number it is, and through when. The chart and the sources expand.
  if (!data || data === 'data_unavailable' || data === 'no_qualifying_station' || data.ytdNormal === 0) return <PrecipVsNormalPanel data={data} countyName={countyName} />
  const below = data.deficit < 0
  const through = data.dataThrough ? new Date(`${data.dataThrough}T12:00:00-06:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null
  return (
    <div className="space-y-3">
      <div>
        <p className="font-dm-sans text-[20px] font-semibold text-ink" data-audit="rain-summary-line">
          <span className="tabular-nums">{data.ytdActual.toFixed(2)}&quot;</span> this year · <span className="tabular-nums">{Math.abs(data.deficit).toFixed(2)}&quot;</span> {below ? 'below' : 'above'} station normal
        </p>
        <p className="mt-0.5 font-dm-sans text-[16px] text-secondary-ink" data-audit="rain-summary-source">
          {data.source === 'grid' ? 'County estimate' : 'Station gauge'}{through ? ` · through ${through}` : ''}
        </p>
      </div>
      {/* 7D.5 — ALWAYS OPEN. This was behind "View history", and the cost of
          opening it is layout only: measured +404px at 390 and +447px at 320,
          and ZERO requests, because the data is already resolved server-side
          on precipPromise and the panel is inert markup either way. A chart
          that costs nothing to show should not ask to be asked. */}
      <div data-audit="rain-history">
        <p className="font-dm-sans text-[14px] font-medium uppercase tracking-wide text-secondary-ink">This year against the 30-year normal</p>
        <div className="mt-2"><PrecipVsNormalPanel data={data} countyName={countyName} /></div>
      </div>
      {sources && (
        <Disclosure title="Sources and calculation" audit="rain-sources" summary={data.source === 'grid' ? 'PRISM county estimate · station normal' : `${data.label} · station normal`}>
          {sources}
        </Disclosure>
      )}
    </div>
  )
}

// Quiet on-brand placeholder while the panel streams (animate-pulse is disabled in
// this project's @theme, so it uses a scoped keyframe).
export function RainfallPanelSkeleton() {
  return (
    <Card className="p-4 sm:p-6" aria-hidden="true">
      <style>{`@keyframes dlRainShimmer{0%,100%{opacity:.55}50%{opacity:.85}}.dl-rain-skel{animation:dlRainShimmer 1.4s ease-in-out infinite}`}</style>
      <div className="dl-rain-skel h-40 w-full rounded-lg bg-forest-green/5" />
      <div className="mt-4 grid grid-cols-3 gap-3">
        <div className="dl-rain-skel h-12 rounded-lg bg-forest-green/5" />
        <div className="dl-rain-skel h-12 rounded-lg bg-forest-green/5" />
        <div className="dl-rain-skel h-12 rounded-lg bg-forest-green/5" />
      </div>
    </Card>
  )
}

// 7-day NWS point forecast — awaited INSIDE a Suspense boundary so the 2-step NWS call
// (points → forecast) never blocks the weather-view paint, exactly like the rainfall
// panel. getLocalForecast owns its own timeout + cache + honest-null; a null degrades to
// ForecastPanel's "temporarily unavailable", never a stale or blank-as-loaded card.
/** Minutes past which a forecast says its age in words — the morning page's own three hours. */
const FORECAST_OLD_MIN = (MORNING_HOLD.forecast * FORECAST_OLD_HOLDS) / 60
export async function ForecastPanelAsync({ dataPromise }: { dataPromise: Promise<LocalForecast | null> }) {
  const data = await dataPromise
  // Block 64: an old forecast always says its age. Past three hours — the morning page's own line and
  // its own words — the copy says how old it is, above the days it is about to be read for.
  const ageMin = data?.readAt ? Math.floor(((await ageNow()) - Date.parse(data.readAt)) / 60_000) : 0
  const old = Number.isFinite(ageMin) && ageMin > FORECAST_OLD_MIN
  return (
    <>
      {old && <p className="mb-2 font-dm-sans text-[17px] font-semibold text-amber-900" data-audit="forecast-old" data-read-at={data?.readAt ?? ''}>This forecast is {ageWords(ageMin)} old.</p>}
      <ForecastPanel data={data} />
    </>
  )
}

export function ForecastPanelSkeleton() {
  return (
    <Card className="p-4 sm:p-5" aria-hidden="true">
      <style>{`@keyframes dlFcShimmer{0%,100%{opacity:.55}50%{opacity:.85}}.dl-fc-skel{animation:dlFcShimmer 1.4s ease-in-out infinite}`}</style>
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="dl-fc-skel h-[92px] w-[64px] shrink-0 rounded-xl bg-forest-green/5" />
        ))}
      </div>
    </Card>
  )
}

// LFP status alert — the slow external USDM consecutive-weeks eligibility fetch is held
// as a PROMISE and awaited INSIDE a Suspense boundary so it NEVER blocks the page/news
// paint (same pattern as the rainfall + forecast panels). The promise resolves to a
// tagged outcome: a USDM outage/timeout → { ok: false } → the alert's honest
// "unavailable" state, never a false zero. The SAME promise feeds the Drought view's
// hero/banner/accordion (computed once, used in both).
// result is nullable: computeLfpEligibility returns null if the county FIPS doesn't
// resolve (near-unreachable here — selectedCounty is already resolved). A null result
// or { ok: false } both degrade the alert to its honest "unavailable" state.
export type LfpFetchOutcome = { ok: true; result: LfpEligibilityResult | null } | { ok: false }

// ─── View bodies — one async server component per peer view ────────────────
// Each is rendered on EVERY load (Commit 2 of the perf block: the toggle is
// client state, not a navigation) but behind its own Suspense boundary, so
// the shell + the always-on stack paint from the head reads alone and each
// body streams in when its own reads finish. The data each one gathers is
// exactly what the page used to gather only when that view was open; the
// gating on `view` is gone, nothing else moved. Signed-out gates and honest
// degrade states are unchanged inside.

export async function WeatherViewBody({
  selectedCounty, latest, nationalMap, user, lfpPromise, precipPromise, forecastPromise = null, alertsPromise = null, titled = false, programs = null, only = null,
}: {
  selectedCounty: CountyRow
  latest: DroughtReading | null
  nationalMap: OfficialMapRecord | null
  user: { id: string } | null
  lfpPromise: Promise<LfpFetchOutcome>
  precipPromise: Promise<PrecipNormalResult>
  forecastPromise?: Promise<LocalForecast | null> | null   // Block 6B — the forecast leads the Weather destination
  alertsPromise?: Promise<ActiveAlert[] | null> | null      // Block 7 — an active warning, when present, comes first
  titled?: boolean                                         // Block 6B — the private /weather route owns its h1
  only?: 'programs' | null                                 // Block 7D.6 — /weather/programs renders this section alone
  programs?: React.ReactNode                               // Block 7.8 — LFP status + program deadlines, moved off Today
}) {
  const db = createServiceClient()
  let history: DroughtReading[]                     = []
  let threeYearHistory: DroughtHistoryWeek[]        = []
  let stateMap: OfficialMapRecord | null            = null
  let lfpResult: LfpEligibilityResult | null          = null
  let regionalMapUrl: string | null                 = null
  let hayNearbyCount: number                        = 0
  let hayPrimaryVariety: string | null              = null
  let hayAvgPrice: number | null                    = null   // average DELIVERED $/ton, sell-only

  const state = selectedCounty.state

  // Run all ranch-view queries in parallel
  const [
    historyRes,
    stateMapRes,
    lfpRes,
    threeYearRaw,
    hayListingsRes,
  ] = await Promise.all([
    // 52 weeks of drought data for this county
    db
      .from('drought_data')
      .select('week_date, d0, d1, d2, d3, d4')
      .eq('county_id', selectedCounty.id)
      .order('week_date', { ascending: false })
      .limit(52),

    // State-level USDM map
    db
      .from('official_maps')
      .select('id, map_type, scope, release_date, image_url, source_url')
      .eq('map_type', 'usdm_state')
      .eq('scope', state)
      .order('release_date', { ascending: false })
      .limit(1)
      .maybeSingle(),

    // LFP eligibility — reuse the hoisted always-run promise (computed ONCE, shared
    // with the LFP alert). Same tagged { ok, result } outcome the destructure expects.
    lfpPromise,

    // 3-year weekly drought history from USDM API (statisticsType=2 = actual per-category %)
    (() => {
      const { today, threeYearsAgo } = droughtHistoryWindow()
      return fetch(
        `https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent` +
        `?aoi=${selectedCounty.fips}&startdate=${threeYearsAgo}&enddate=${today}&statisticsType=2`,
        { headers: { Accept: 'application/json' }, next: { revalidate: 86400 }, signal: timeoutSignal() },
      )
        .then(r => r.ok ? r.json() : [])
        .catch(() => [])
    })(),

    // Active hay listings — fetched for the nearby + cash-to-hay cards.
    // Marketplace flagged off → skip the query entirely (the card is gated too).
    flagEnabled('marketplace')
      ? db
          .from('hay_listings')
          .select('id, listing_type, hay_type, price_per_ton, counties(lat, lon, state)')
          .eq('active', true)
          .gt('expires_at', new Date().toISOString())
      : Promise.resolve({ data: [] }),
  ])

  history            = historyRes.data ?? []
  threeYearHistory   = (Array.isArray(threeYearRaw) ? threeYearRaw : []).map(
    (row: { mapDate: string; none: number; d0: number; d1: number; d2: number; d3: number; d4: number }) => ({
      // mapDate is an ISO datetime string: "2026-05-19T00:00:00"
      date: row.mapDate.slice(0, 10),
      none: row.none,
      d0:   row.d0,
      d1:   row.d1,
      d2:   row.d2,
      d3:   row.d3,
      d4:   row.d4,
    }),
  ).reverse()
  stateMap           = stateMapRes.data as OfficialMapRecord | null
  lfpResult          = lfpRes.ok ? lfpRes.result : null

  if (selectedCounty.lat != null && selectedCounty.lon != null) {
    const buyer = { lat: selectedCounty.lat, lon: selectedCounty.lon }

    // One consistent set: ACTIVE SELL listings, priced, with seller coords,
    // within 200 ROAD miles (haversine × circuity factor). deliveredCost enforces sell +
    // price + coords and returns the road-mile distance we gate and average on.
    const nearbySell = (hayListingsRes.data ?? [])
      .map(l => {
        const row = l as unknown as {
          hay_type: string | null
          listing_type: string
          price_per_ton: number | null
          counties: { lat: number | null; lon: number | null } | null
        }
        return { hayType: row.hay_type, dc: deliveredCost(buyer, row) }
      })
      .filter((x): x is { hayType: string | null; dc: DeliveredCost } =>
        x.dc !== null && x.dc.miles <= 200,
      )

    hayNearbyCount = nearbySell.length

    if (nearbySell.length > 0) {
      // Most common hay variety among the nearby sell listings
      const varietyCounts: Record<string, number> = {}
      for (const { hayType } of nearbySell) {
        if (hayType) varietyCounts[hayType] = (varietyCounts[hayType] ?? 0) + 1
      }
      hayPrimaryVariety = Object.entries(varietyCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null

      // Average DELIVERED price/ton (not raw price) — matches the delivered framing
      const sum = nearbySell.reduce((acc, { dc }) => acc + dc.delivered, 0)
      hayAvgPrice = Math.round(sum / nearbySell.length)
    }
  }

  if (nationalMap?.release_date) {
    const region = getUsdmRegion(selectedCounty.state)
    if (region !== 'national') {
      const releaseDate = new Date(nationalMap.release_date + 'T00:00:00Z')
      const mapDate = new Date(releaseDate.getTime() - 2 * 24 * 60 * 60 * 1000)
      const compact = mapDate.toISOString().slice(0, 10).replace(/-/g, '')
      regionalMapUrl = `https://droughtmonitor.unl.edu/data/png/${compact}/${compact}_${region}_text.png`
    }
  }

  // ── Own ground (S4) — the signed-in user's places for the Weather map overlay.
  // Fetched only where the map renders (drought view), via the page's USER-SCOPED
  // client (third RLS consumer). Signed out → null → the public map is unchanged.
  // A failed read → error:true so the map's status line says so (never a silent
  // absence); an auth-resolution failure → null (indistinguishable from signed
  // out, and treated as such).
  let ownGround: { places: OwnPlace[]; devices: OwnDevice[]; error: boolean } | null = null
  {
    try {
        const sb = await createClient()
      if (user) {
        // Places + PLACED devices in parallel (unplaced devices are honestly
        // off the map — the Devices tab is the full registry).
        const [placesRes, devicesRes] = await Promise.all([
          // Block 12 (12.4): trashed rows are not on the map. A plain ternary
          // rather than liveOnly(): the generic against this client's full
          // Database type is "excessively deep" for the checker.
          sb.from('places').select('id, name, kind, geometry').is('retired_at', null).is('deleted_at', null).order('name', { ascending: true }),
          sb.from('devices').select('id, name, battery_pct, last_seen, place_id').not('place_id', 'is', null).is('deleted_at', null),
        ])
        ownGround = {
          places:  (placesRes.data ?? []) as OwnPlace[],
          devices: (devicesRes.data ?? []) as OwnDevice[],
          error:   !!placesRes.error || !!devicesRes.error,
        }
      }
    } catch {
      ownGround = null
    }
  }

  // Default reference estimate (100 head beef_adult) — feeds the hay card's
  // cash-to-hay line and the eligibility-math accordion preview.
  const bannerDefaultEstimate = (lfpResult && lfpResult.maxTier >= 1 && lfpResult.payments > 0)
    ? estimatePayment('beef_adult', 100, lfpResult.payments).cappedEstimate
    : 0

  // FSA-enforcement gate for the DOLLAR-bearing surfaces. The estimate above stays the real
  // value; this only gates VISIBILITY. A 'pending_obbba' county (D2 qualifies under OBBBA but
  // FSA hasn't loaded the 2026 maps) shows the amber pending banner and NO dollar figure.
  const lfpOfficial = !!lfpResult && lfpResult.enforcement === 'officially_eligible'
  // Cash-to-hay: how many tons the estimated LFP check buys at the average
  // delivered price nearby. Honest only when both the estimate and a real
  // delivered average exist; otherwise null → soft browse fallback.
  const cashToHayTons = (bannerDefaultEstimate > 0 && hayAvgPrice != null && hayAvgPrice > 0)
    ? Math.round(bannerDefaultEstimate / hayAvgPrice)
    : null

  // ── 7D.6 — /weather/programs: this section, alone, on its own page ──────────
  // NOT a fifth tab: four at 320 is already tight, and /weather/locations and
  // /weather/radar are the established pattern for a Weather destination that
  // is not one. The data path is the Weather body's, unchanged — the page is
  // the same body asked for one section, so a program surface can never drift
  // from the county the rest of Weather is showing.
  //
  // LRP is NOT here. It stays on Markets, where someone is deciding whether to
  // sell; duplicating a price floor would give the ranch two places to read one
  // number. Programs links to it instead.
  if (only === 'programs') {
    return (
      <>
        <h1 className="type-page-heading text-ink" data-audit="programs-title">Programs · {selectedCounty.name}, {selectedCounty.state}</h1>
        <p className="font-dm-sans text-[16px] text-secondary-ink" data-audit="programs-intro">
          FSA makes the final determination on every one of these.
        </p>
        {/* Block 52: the cards themselves. Block 44 put them first on Weather and
            took them off this page, which left the door marked "Drought, LFP and
            PRF" opening on neither. Today's one money line lands here, so the
            LFP card, the deadlines and any change not yet marked seen are here. */}
        <div className="space-y-4" data-audit="programs-cards">{programs}</div>
        <section aria-labelledby="programs-lrp-h" className="space-y-2">
          <h2 id="programs-lrp-h" className={`${EYEBROW} !text-ink`}>Price protection</h2>
          <Link href="/markets" className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-3 hover:bg-forest-green/[0.03]" data-audit="programs-lrp-link">
            <span className="min-w-0">
              <span className="block font-dm-sans text-[17px] font-semibold text-ink">LRP is on Markets</span>
            </span>
            <span aria-hidden className="shrink-0 font-dm-sans text-[17px] text-secondary-ink">→</span>
          </Link>
        </section>
      </>
    )
  }

  return (
    <>
      {titled && <h1 className="type-page-heading text-ink" data-audit="weather-title">Weather · {selectedCounty.name}, {selectedCounty.state}</h1>}
      {/* Which county you're looking at (flow, commit 4) — signed in, the county
          selector lives HERE, framed as changing the county in view. Public
          information context only; it never changes the ranch. */}
      {user && (
        <div>
          <p className={`${EYEBROW} mb-2`}>Looking at</p>
          <div className="flex flex-wrap items-start gap-2">
            <div className="min-w-[220px] flex-1">
              <CountySelector selectedCounty={selectedCounty} view="drought" />
            </div>
            <HomeCountyButton countyFips={selectedCounty.fips} countyName={selectedCounty.name} />
            <WatchlistButton countyId={selectedCounty.id} countyName={selectedCounty.name} />
          </div>
        </div>
      )}
      {/* Block 44: programs first — what the county's status means, what it may qualify for, FSA decides. */}
        <div data-audit="weather-programs">{programs}</div>
      {/* 1. The forecast, first (Block 6B). Today keeps a two-line preview only. */}
      {/* Block 7 (Part 2): the order — active warning (when present) → seven-day forecast → rain on my
          places (signed in) → county rainfall summary → drought status. Everything else expands. */}
      {alertsPromise && (
        <Suspense fallback={null}>
          <ActiveWarningCard dataPromise={alertsPromise} />
        </Suspense>
      )}
      {forecastPromise && (
        <section aria-labelledby="wx-forecast-h" data-audit="weather-forecast">
          <h2 id="wx-forecast-h" className={`${EYEBROW} mb-3 !text-ink`}>7-day forecast · NWS</h2>
          <Suspense fallback={<ForecastPanelSkeleton />}>
            <ForecastPanelAsync dataPromise={forecastPromise} />
          </Suspense>
        </section>
      )}
      {forecastPromise && (
        <Suspense fallback={null}>
          <WeatherReads lat={selectedCounty.lat ?? 0} lon={selectedCounty.lon ?? 0} forecastPromise={forecastPromise} precipPromise={precipPromise} />
        </Suspense>
      )}
      {/* 2. Recorded rain at my places — gauge readings only, source named. */}
      {/* Block 7 (Part 3): rain on my places — the latest reading per place, who recorded it, missing never zero. */}
      {/* Block 49 (R1): signed out, the one teaser stands where the person's places would be. */}
      {!user && <LockedTeaser label="Weather at your places" audit="locked-weather-places" />}
      <Suspense fallback={null}>
        <RainOnMyPlaces user={user} />
      </Suspense>
      {/* 3. County rainfall estimate vs station normal — the scope in the title; two sources, never one instrument. */}
      <section aria-labelledby="wx-normal-h" data-audit="weather-estimate">
        <h2 id="wx-normal-h" className={`${EYEBROW} mb-3 !text-ink`}>County rainfall · {selectedCounty.name}</h2>
        <Suspense fallback={<RainfallPanelSkeleton />}>
          <RainfallPanelAsync dataPromise={precipPromise} countyName={selectedCounty.name} sources={<p className="font-dm-sans text-[14px] text-secondary-ink" data-audit="estimate-footer">NOAA COOP station or PRISM estimate · normal: 30-year</p>} />
        </Suspense>
      </section>
      {/* 4. County drought — the renamed card, with its timeline period labeled. */}
      {latest && (
        <LatestReadingCard latest={latest} history={threeYearHistory} />
      )}
      {/* The 7-day forecast carousel left this view (layout, commit 3): it
          renders on Today only — one carousel, one place. */}

      {/* Weather verdict band — fills in Slice 4 (renders nothing yet) */}

      {/* Regional conditions map — COLLAPSED BY DEFAULT (Block 2): a 400px canvas
          everyone has already scrolled is reference material, not a daily signal;
          the LatestReadingCard above carries the current category + 3-year ribbon.
          Collapsed, the ssr:false map client NEVER mounts (DashboardAccordion
          renders children only when open), so the Leaflet payload is spent on
          demand — restoring the collapsed-accordion economy the loader was
          originally built for. The USDM week stays visible in the preview so
          freshness is never hidden behind the fold (data-derived, never today's
          date). Own-ground places/device pins draw when expanded, unchanged. */}
      {/* 5. Radar and the regional map, and where the watched counties live. */}
      {/* Block 7 (1): this is a DROUGHT map. Radar has been parked in the layer registry since
          July 26 (inToggle:false; proxy and renderer intact, deferred not dead), and 6F shipped a
          sentence claiming it as the first layer — a checkable claim production contradicted. No
          copy here names a layer the registry has parked; the daily loop checks that generally. */}
      <section aria-labelledby="wx-drought-map-h" data-audit="weather-drought-map" className="space-y-3">
        <h2 id="wx-drought-map-h" className={`${EYEBROW} !text-ink`}>Drought map</h2>
        <p className="font-dm-sans text-[16px] text-ink">
          <Link href="/weather/locations" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2">My Counties →</Link>
        </p>
      <DashboardAccordion
        defaultOpen
        title="Drought map"
        preview={latest ? `U.S. Drought Monitor · valid ${formatDate(latest.week_date)} · released ${formatDate(usdmReleaseDate(latest.week_date))}` : 'U.S. Drought Monitor'}
      >
        <RegionalMapLoader
          fips={selectedCounty.fips}
          center={selectedCounty.lat != null && selectedCounty.lon != null ? [selectedCounty.lat, selectedCounty.lon] : null}
          countyLabel={`${selectedCounty.name}, ${selectedCounty.state}`}
          runtime={{
            usdm: {
              fallbackImage: {
                url: regionalMapUrl ?? stateMap?.image_url ?? nationalMap?.image_url ?? null,
                sourceUrl: 'https://droughtmonitor.unl.edu/CurrentMap.aspx',
              },
            },
            // County-dynamic NWS alerts endpoint (client-fetched like the other layers).
            alerts: { endpoint: `/api/layers/alerts?area=${selectedCounty.state}` },
          }}
          ownGround={ownGround}
        />
      </DashboardAccordion>
      </section>


      {!history.length && (
        <Card shadow="none" className="px-6 py-8 text-center">
          <p className="text-[16px] text-secondary-ink font-dm-sans">
            No drought data yet for this county.
          </p>
        </Card>
      )}

      {history.length > 0 && (
        <>
          {/* LAYER 2 — The why (compact cards, always visible) */}
          <div className="space-y-3">

            {/* Hay (consolidated) — supply nearby + cash-to-hay context + one CTA.
                Rides the marketplace flag: no listings fetch, no card, no /hay CTA. */}
            {flagEnabled('marketplace') && (
            <Card shadow="none" className="px-5 py-4">
              <p className={`${EYEBROW} mb-3`}>
                Hay nearby
              </p>

              {hayNearbyCount > 0 ? (
                <p className="font-fraunces text-base font-semibold text-forest-green leading-snug sm:text-lg">
                  {hayNearbyCount} hay listing{hayNearbyCount !== 1 ? 's' : ''} within 200 miles
                  {hayPrimaryVariety && ` · ${hayPrimaryVariety.toLowerCase()}`}
                  {hayAvgPrice && ` · avg $${hayAvgPrice}/ton`}
                </p>
              ) : (
                <p className="font-fraunces text-base font-semibold text-secondary-ink leading-snug sm:text-lg">
                  No hay listed within 200 miles yet.
                </p>
              )}

              {lfpOfficial && bannerDefaultEstimate > 0 && (
                <p className="mt-2 font-dm-sans text-[16px] text-secondary-ink">
                  {cashToHayTons != null && hayAvgPrice != null
                    ? `Your estimated LFP payment (~$${Math.round(bannerDefaultEstimate).toLocaleString()}) could buy roughly ${cashToHayTons.toLocaleString()} ton${cashToHayTons !== 1 ? 's' : ''} of hay delivered to ${selectedCounty.name} County.`
                    : `Your estimated LFP payment is ~$${Math.round(bannerDefaultEstimate).toLocaleString()}.`}
                </p>
              )}

              <Link
                href={`/hay?deliverTo=${selectedCounty.fips}&type=sell`}
                className="mt-3 block w-full rounded-lg bg-forest-green px-4 py-2.5 font-dm-sans text-[16px] font-semibold text-white text-center hover:bg-forest-green/90 transition-colors"
              >
                Browse hay delivered to {selectedCounty.name} →
              </Link>

              {hayNearbyCount === 0 && (
                <p className="mt-3 text-center font-dm-sans text-[14px] text-secondary-ink">
                  <Link href="/hay" className="inline-flex min-h-[48px] items-center underline hover:text-forest-green">Post hay for sale</Link> to reach ranchers in drought-affected counties.
                </p>
              )}

              {lfpOfficial && bannerDefaultEstimate > 0 && (
                <div className="mt-3">
                  <LfpEstimateNote />
                </div>
              )}
            </Card>
            )}

          </div>


        </>
      )}

      {/* ── PROGRAMS (Block 7.8) ────────────────────────────────────────────
          Moved here from Today, not rewritten: the same LFP card with the same
          honesty rules, the same deadline cards, the same LRP wording. None of
          it is something the ranch DOES today — it is what Washington has
          decided about this county — so it belongs with the weather that
          caused it, one tap from the drought reading it depends on.

          It sits last so the 7-2 order above it (warning · forecast · rain on
          my places · county rainfall · drought · map) is untouched. Every
          deadline names its own program (ProgramStatusRow, DeadlineCountdownCard). */}
      {/* 7D.6 — Programs left this page for one of its own. What stays is the
          door to it, where the section used to be. */}
      <section aria-labelledby="wx-programs-h" data-audit="weather-programs-link" className="space-y-2">
        <h2 id="wx-programs-h" className={`${EYEBROW} !text-ink`}>Programs</h2>
        <Link href="/weather/programs" className="flex min-h-[56px] items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-3 hover:bg-forest-green/[0.03]" data-audit="programs-link">
          <span className="min-w-0">
            <span className="block font-dm-sans text-[17px] font-semibold text-ink">Drought, LFP and PRF</span>
          </span>
          <span aria-hidden className="shrink-0 font-dm-sans text-[17px] text-secondary-ink">→</span>
        </Link>
      </section>
    </>
  )
}

export async function HayViewBody({
  selectedCounty,
}: {
  selectedCounty: CountyRow
}) {
  const db = createServiceClient()
  let hayNearbyCards: NearbyHayCard[]               = []   // nearest-4 sell listings — Hay view only
  let hayMapPins: MapListing[]                      = []   // same nearest-4, shaped for the hay map pins

  // ── Hay view data — nearest-4 sell listings (Hay view ONLY) ──────────────────
  // Runs only on view === 'hay' so news/drought never pay for it. Sell-only (matches
  // the "Hay nearby" card's listing-type filter), active, non-expired, with seller
  // county coords (coordless listings are dropped — never ranked, never shown).
  // Ranked by road miles from the home county centroid (selectedCounty), nearest 4.
  if (selectedCounty.lat != null && selectedCounty.lon != null) {
    const buyer = { lat: selectedCounty.lat, lon: selectedCounty.lon }

    const { data: hayRows } = await db
      .from('hay_listings')
      .select(
        'id, listing_type, hay_type, cutting_number, bale_type, storage_method, ' +
        'tonnage, price_per_ton, haul_radius_miles, relief_flag, description, photo_urls, ' +
        'hay_test_protein_pct, hay_test_tdn_pct, hay_test_rfv, hay_test_moisture_pct, ' +
        'counties(id, name, state, lat, lon)',
      )
      .eq('active', true)
      .eq('listing_type', 'sell')
      .gt('expires_at', new Date().toISOString())

    type HayRow = {
      id: string
      listing_type: string
      hay_type: string | null
      cutting_number: number | null
      bale_type: string | null
      storage_method: string | null
      tonnage: number | null
      price_per_ton: number | null
      haul_radius_miles: number | null
      relief_flag: boolean | null
      description: string | null
      photo_urls: string[] | null
      hay_test_protein_pct: number | null
      hay_test_tdn_pct: number | null
      hay_test_rfv: number | null
      hay_test_moisture_pct: number | null
      counties: { id: number; name: string; state: string; lat: number | null; lon: number | null } | { id: number; name: string; state: string; lat: number | null; lon: number | null }[] | null
    }

    const ranked = ((hayRows ?? []) as unknown as HayRow[])
      .flatMap(row => {
        const c = Array.isArray(row.counties) ? row.counties[0] : row.counties
        if (!c || c.lat == null || c.lon == null) return []
        return [{ row, county: { id: c.id, name: c.name, state: c.state, lat: c.lat, lon: c.lon }, miles: Math.round(roadMiles(buyer.lat, buyer.lon, c.lat, c.lon)) }]
      })
      .sort((a, b) => a.miles - b.miles)
      .slice(0, 4)

    // Latest drought tier for the displayed counties — one cheap lookup, only the few
    // counties actually shown. Mirrors the tier derivation used on the marketplace map.
    const countyIds = [...new Set(ranked.map(r => r.county.id))]
    const tierByCounty = new Map<number, number | null>()
    if (countyIds.length > 0) {
      const { data: droughtRows } = await db
        .from('drought_data')
        .select('county_id, d0, d1, d2, d3, d4')
        .in('county_id', countyIds)
        .order('week_date', { ascending: false })
      for (const d of droughtRows ?? []) {
        if (tierByCounty.has(d.county_id)) continue
        tierByCounty.set(
          d.county_id,
          d.d4 > 0 ? 4 : d.d3 > 0 ? 3 : d.d2 > 0 ? 2 : d.d1 > 0 ? 1 : d.d0 > 0 ? 0 : null,
        )
      }
    }

    const signedPhotos = await signHayPhotosForRows(ranked.map(r => r.row))
    hayNearbyCards = ranked.map(({ row, county, miles }): NearbyHayCard => ({
      id:              row.id,
      hayType:         row.hay_type,
      cuttingNumber:   row.cutting_number,
      baleType:        row.bale_type,
      storageMethod:   row.storage_method,
      tonnage:         row.tonnage,
      pricePerTon:     row.price_per_ton,
      haulRadiusMiles: row.haul_radius_miles,
      reliefFlag:      row.relief_flag ?? false,
      hasTest:
        row.hay_test_protein_pct  != null ||
        row.hay_test_tdn_pct      != null ||
        row.hay_test_rfv          != null ||
        row.hay_test_moisture_pct != null,
      photoUrls:       signedPhotos.get(row) ?? [],
      description:     row.description,
      countyName:      county.name,
      state:           county.state,
      miles,
      droughtTier:     tierByCounty.get(county.id) ?? null,
      delivered:       deliveredCost(buyer, { listing_type: row.listing_type, price_per_ton: row.price_per_ton, counties: county }),
    }))

    // Same nearest-4, shaped for the map pins (reuses the marketplace map renderer).
    hayMapPins = ranked.map(({ row, county }): MapListing => ({
      id:           row.id,
      hay_type:     row.hay_type,
      listing_type: row.listing_type,
      price_per_ton: row.price_per_ton,
      tonnage:      row.tonnage,
      lat:          county.lat,
      lon:          county.lon,
      drought_tier: tierByCounty.get(county.id) ?? null,
      county_name:  county.name,
      state:        county.state,
    }))
  }

  return (
    <>
      <div className="space-y-4">
        <p className={EYEBROW}>
          Hay for sale near you
        </p>

        {/* Map-prominent lead: the nearest-4 pinned on a hay map centered on the
            home county. Pins tap → /hay/[id]. Renders whenever the home county has
            a centroid (the drought overlay gives regional context even at 0 pins). */}
        {selectedCounty.lat != null && selectedCounty.lon != null && (
          <HayMapLoader
            listings={hayMapPins}
            center={[selectedCounty.lat, selectedCounty.lon]}
          />
        )}

        {/* Honest explainer of the hay-score choropleth — collapsed by default,
            opens inline (reuses DashboardAccordion's toggle so it matches the rest
            of the dashboard and can't trap the user). Copy is edited in one place
            after the calibration drive; render-only, no score/backend tie-in. */}
        <DashboardAccordion title="How the Hay Score works">
          <div className="space-y-4 font-dm-sans text-[16px] leading-relaxed text-ink">
            <p>
              Each county gets a 0–100 score for how its hay outlook is shaping up this
              season. Greener is better, redder is worse. It&rsquo;s built from four things:
            </p>
            <ul className="space-y-2">
              <li>
                <span className="font-semibold text-ink">Rain so far</span> — this year&rsquo;s
                moisture vs. normal for that county, updated weekly.
              </li>
              <li>
                <span className="font-semibold text-ink">How the season started</span> — drought
                and moisture on hand at green-up. A county that started dry stays capped, no
                matter how spring went.
              </li>
              <li>
                <span className="font-semibold text-ink">Spring frost</span> — whether a killing
                freeze hit after a county greened up, when new growth was tender. Counties that
                greened up early and got frosted score lower than ones still dormant when the
                cold came.
              </li>
              <li>
                <span className="font-semibold text-ink">Heat &amp; dry stress</span> — hot,
                windy, dry stretches that pull moisture out of the crop, weighted toward the
                stages when it hurts most.
              </li>
            </ul>
            <p>
              <span className="font-semibold text-ink">What it is and isn&rsquo;t.</span> This is
              an early, free tool, and the exact numbers are still being calibrated against real
              fields — including a drive across these counties this season. Treat the score as a
              directional read on the region, not a verdict on any one field, and not a
              substitute for walking your own ground. Conditions change fast as rain comes. If a
              county looks wrong to you, that&rsquo;s worth knowing — tell us.
            </p>
            <p className="text-secondary-ink">
              Data: PRISM precip, gridMET temperature/humidity/wind, USDM drought monitor.
              Updated weekly, provisional for the current season.
            </p>
          </div>
        </DashboardAccordion>

        <HayNearbyCards listings={hayNearbyCards} deliverToFips={selectedCounty.fips} />

        <div className="flex flex-col gap-3 sm:flex-row">
          <Link
            href="/hay"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-lg bg-forest-green px-4 font-dm-sans text-[16px] font-medium text-cream transition-colors hover:bg-forest-green/90"
          >
            Browse all hay
          </Link>
          <Link
            href="/hay"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-lg border border-forest-green/20 bg-white px-4 font-dm-sans text-[16px] font-medium text-forest-green transition-colors hover:bg-forest-green/5"
          >
            Post a listing
          </Link>
        </div>
      </div>
    </>
  )
}

/** The history card's painted box (767 px at 390 wide, measured 2026-10-06), held until the chart's series are read. */
function MarketsHistoryHold() {
  return <div className="h-[767px] rounded-xl border border-forest-green/10 bg-white" aria-hidden data-audit="history-card-hold" />
}

export async function MarketsViewBody({
  selectedCounty, lots: allLots, followed, signedIn, homeFips, supabase, sellBarn = null, ranchId = null, selectedLotId = null, titled = false,
}: {
  followed: string[]   // Block 40 — the ids Markets prices; already read against the live lots
  signedIn: boolean    // Block 40 — a visitor with no account reads the county's barn, not a list of bunches
  ranchId?: string | null   // Block 4A — the ranch whose herd value history the anchor reads
  selectedLotId?: string | null   // Block 6B — ?lot= from Ranch → Cattle; the comparison and the chart follow it
  titled?: boolean                // Block 6B — the private /markets route owns the page's h1 ("Markets · {area}")
  selectedCounty: CountyRow
  sellBarn?: string | null   // Block 2.5 A2 — the "where I sell" pin (operation_profiles.sell_barn_slug)
  // The herd anchor is THIS body's (views2, commit 2): the profile's lots, the
  // home county, and the user-scoped client come from whoever renders it —
  // the page (eager ?view=markets) or the deferred loader — and the anchor is
  // computed here, once, for both paths. hasHerd = the anchor exists.
  lots: Lot[]
  homeFips: string | null
  supabase: Awaited<ReturnType<typeof createClient>>
}) {
  // Block 40: Markets prices what a person says they will sell. The followed
  // list is read against the live lots upstream, so a deleted or split bunch
  // is simply not here — never an empty row.
  const lots = followedLive(followed, allLots)
  const chooser = <FollowedBunches lots={allLots.map(l => ({ id: l.id, label: bunchLabel(l) }))} followed={lots.map(l => l.id)} />
  // Barns for the county in view, resolved ONCE: the reported sale reads them,
  // and when the county in view is the home county the herd anchor reuses them
  // instead of resolving the same barns a second time. A different home county
  // resolves its own set, concurrently.
  const viewedBarns = resolveBarns(selectedCounty.fips, sellBarn)
  const canAnchor = lots.length > 0 && !!homeFips
  const anchorPromise = canAnchor
    ? (homeFips === selectedCounty.fips ? viewedBarns : resolveBarns(homeFips!, sellBarn))
        .then(resolved => getHerdAnchor({ lots, homeFips: homeFips!, supabase, resolved, ranchId }))
        .catch(() => null)
    : Promise.resolve(null)
  // LRP coverage-price floor — gated to the Markets view so news/drought/hay never pay
  // for it. getLatestLrp is a fast Supabase SELECT (the RMA fetch is the offline seed,
  // not a request-path call), so a direct await is fine — no Suspense needed. 'MT' is the
  // seeded national-index snapshot; the card frames it as the CME national floor, never a
  // state-specific claim. A miss degrades to 'none'/'data_unavailable', never a fake price.
  let lrpResult: LrpResult = { status: 'none' }
  // The reported sale (Block 2) — same gating and same character as LRP: a pure
  // Supabase SELECT (the external fetch lives in the snapshot cron, never the
  // request path), degrading to its own honest state.
  let localAuction: LocalAuctionResult = { status: 'no_coverage' }

  // Block 40: national beef, corn, moisture, crop condition and the cattle
  // cycle are no longer fetched — nothing on this page was tied to a bunch.
  const [lrpRes, localRes, anchor] = await Promise.all([
    getLatestLrp('MT'),
    viewedBarns.then(resolved => getLocalAuctionRead(selectedCounty.fips, resolved)),
    anchorPromise,
  ])
  lrpResult = lrpRes
  localAuction = localRes
  // The barns we carry, for the "Where I sell" pin — every geocoded barn, fresh or stale.
  const resolvedView = await viewedBarns
  const barnOptions = [...resolvedView.ranked, ...resolvedView.stale]
    .map(b => ({ slug: b.slug_id, name: b.barn_name, town: b.town.replace(/,\s*[A-Z]{2}$/, '') }))
    .filter((o, i, arr) => arr.findIndex(x => x.slug === o.slug) === i)
    .sort((a, b) => a.name.localeCompare(b.name))

  const area = (resolvedView.local[0] ?? resolvedView.nearest_comp)?.town.replace(/,\s*[A-Z]{2}$/, '') ?? selectedCounty.name
  const localSlug = (resolvedView.local[0] ?? resolvedView.nearest_comp)?.slug_id ?? null
  const refStale = localAuction.status === 'ok' ? saleAge(area, localAuction.saleDate).stale : false

  return (
    <>
      {/* ── Block 7C — the page reads top to bottom, and nothing is said twice ──
          1 Your cattle · 2 Reported sale · 3 Price history · 4 What changed ·
          5 Other cattle markets · 6 Price protection · 7 Broader context ·
          8 Preferred sale barn.

          The order inverts what was here. Markets used to open with the class
          price and put this rancher's own money three screens down; now the
          ledger's answer leads and the market facts support it. The title lost
          "· Billings" (ReportedSale names the barn, and "Markets · Billings"
          read as a place rather than a page) and the three-date strip is gone —
          each section carries its own as-of, and the one that dates the page's
          figures is the staleness line in the reported-sale block. */}
      {titled
        ? <h1 className="type-page-heading text-ink" data-audit="markets-title">Markets</h1>
        : <p className="type-page-heading text-ink" data-audit="markets-title">Markets</p>}

      {/* Block 40: nothing followed → the list of bunches is the page, the barn
          setting under it; nothing is priced that nobody said they would sell.
          A visitor with no account has no bunches to follow: the county's
          reported sale and its history are the public read, as the front door
          promises. */}
      {lots.length === 0 && signedIn && (
        <>
          {chooser}
          {homeFips && barnOptions.length > 0 && <SellBarnPicker options={barnOptions} current={sellBarn} />}
        </>
      )}
      {lots.length === 0 && !signedIn && (
        <>
          {/* Block 49 (R1): the bunch block's place, held by the one teaser. */}
          <LockedTeaser label="Your bunches priced here" audit="locked-markets-bunches" />
          <ReportedSale result={localAuction} volume={null} />
          <section aria-labelledby="price-history-h" data-audit="price-history-section" className="space-y-3">
            <Suspense fallback={<MarketsHistoryHold />}>
              <MarketsHistory resolved={resolvedView} lots={lots} selectedLotId={null} />
            </Suspense>
          </section>
        </>
      )}
      {lots.length > 0 && <>

      {/* 1 — the answer. One lot, the select beneath it, no summed total. */}
      {anchor && (
        <MarketComparisons
          estimate={anchor.estimate}
          lots={lots}
          trend={anchor.trend}
          selectedLotId={selectedLotId}
          area={area}
          localSlug={localSlug}
          part="cattle"
          stale={refStale}
        />
      )}

      {/* 2 — the evidence, once, directly under the number it backs. */}
      <ReportedSale result={localAuction} volume={anchor?.trend?.volume ?? null} />

      {/* 3 — price history: the chart, its selection strip, and the spread and
          movement rows that belong to the same question. */}
      <section aria-labelledby="price-history-h" data-audit="price-history-section" className="space-y-3">
        {/* Block B: the chart is context; the numbers above are the point. Its own
            boundary, and its own held space — the history card's painted box — so
            what changed and price protection below do not move when it lands. */}
        <Suspense fallback={<MarketsHistoryHold />}>
          <MarketsHistory resolved={resolvedView} lots={lots} selectedLotId={selectedLotId} />
        </Suspense>
        {anchor && <PriceHistoryPanel trend={anchor.trend} pageBarn={localAuction.status === 'ok' ? localAuction.barnName : null} />}
      </section>

      {/* 4 — what changed, per followed bunch. Block 40: the barn's own
          "since you checked" lines are gone — not tied to a bunch. */}
      {anchor && (
        <section aria-labelledby="what-changed-h" data-audit="what-changed">
          <h2 id="what-changed-h" className={`${EYEBROW} !text-ink`}>Changes since you checked</h2>
          <Card shadow="none" className="mt-2 px-5 py-4">
            {anchor && (
              <MarketComparisons
                estimate={anchor.estimate}
                lots={lots}
                trend={anchor.trend}
                selectedLotId={selectedLotId}
                area={area}
                localSlug={localSlug}
                part="changed"
              />
            )}
          </Card>
        </section>
      )}

      {/* 6 — price protection. One row is the answer; the calculator, per-lot
          floors, endorsements, premiums and basis sit behind one disclosure. */}
      <section className="space-y-3" aria-labelledby="price-protection-h" data-audit="price-protection">
        <h2 id="price-protection-h" className={`${EYEBROW} !text-ink`}>Price protection</h2>
        {(() => {
          const ok = anchor?.outlook && anchor.outlook.status === 'ok' ? anchor.outlook : null
          const selLot = ok ? (ok.lots.find(l => l.lotId === selectedLotId && l.state === 'priced') ?? ok.lots.find(l => l.state === 'priced') ?? null) : null
          const lrp = lrpResult.status === 'ok' ? lrpResult.lrp : null
          const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
          const line = selLot?.floor
            ? `LRP references · ${selLot.label}: reference floor $${selLot.floor.coverage_price.toFixed(2)}/cwt · ${selLot.floor.endorsement_length_weeks}-wk`
            : lrp ? `LRP references · floor $${lrp.coverage_price.toFixed(2)}/cwt · ${lrp.endorsement_length_weeks}-wk endorsement` : 'LRP references · temporarily unavailable'
          const stale = lrp?.stale ? ` · latest available, as of ${fmt(lrp.effective_date)}` : ''
          return <p className="font-dm-sans text-[17px] text-ink" data-audit="price-protection-row">{line}{stale}<span className="block text-[14px] text-secondary-ink">A CME national index floor, not your local cash price — basis varies.</span></p>
        })()}
        <Disclosure title="Calculator and endorsements" audit="price-protection-more" remember="price-protection" summary="Per-bunch reference floors, the endorsement ladder, premiums, basis">
          <div className="space-y-3">
            {anchor && <PriceProtectionPanel outlook={anchor.outlook} />}
            <LrpMarketsCard result={lrpResult} />
          </div>
        </Disclosure>
      </section>

      {/* Block 40: which bunches this page prices — the list, folded to one line. */}
      {chooser}

      {/* 8 — the setting, at the bottom with the other settings, not above the
          data it configures. */}
      {homeFips && barnOptions.length > 0 && <SellBarnPicker options={barnOptions} current={sellBarn} />}
      </>}
    </>
  )
}


// ─── Deferred render — what the server action returns on first activation ───
// Resolves the county and the session the way the page does (one service
// read, one getUser), then builds exactly the element the page would have put
// in the panel: same bodies, same Suspense fallbacks, same signed-out gates.
// External calls the page already made for the always-on stack (LFP
// eligibility, NWS, ACIS) are unstable_cache / fetch-cache hits here. An
// unknown county → null (nothing to show; the page itself would say so).
export type DeferredViewKey = Exclude<DashboardViewKey, 'news'>

export async function renderDeferredView(key: DeferredViewKey, params: ViewParams): Promise<ReactNode> {
  const db = createServiceClient()
  const supabase = await createClient()
  const [countyRes, session] = await Promise.all([
    db.from('counties').select('id, fips, name, state, lat, lon').eq('fips', params.fips).single(),
    supabase.auth.getUser().then(r => r.data.user).catch(() => null),
  ])
  const county = countyRes.data as CountyRow | null
  if (!county) return null
  const user = session ? { id: session.id } : null

  switch (key) {
    case 'jobs':
      return (
        <Suspense fallback={<JobsViewSkeleton />}>
          <JobsView user={user} />
        </Suspense>
      )
    case 'markets': {
      // The herd anchor's inputs — lots from the profile, the home county —
      // read here, side by side, exactly as the page head reads them.
      let lots: Lot[] = []
      let followed: string[] = []
      let homeFips: string | null = null
      let sellBarn: string | null = null
      let ranchId: string | null = null
      if (user) {
        const [profile, hf] = await Promise.all([
          getOperationProfile({ supabase, user }),
          getHomeCountyFips(user.id).catch(() => null),
        ])
        const herd = profile.status === 'ok' ? (profile.profile.herd as { lots?: Lot[]; followed?: string[] } | null) : null
        lots = Array.isArray(herd?.lots) ? herd!.lots : []
        followed = Array.isArray(herd?.followed) ? herd!.followed : []
        homeFips = hf
        sellBarn = profile.status === 'ok' ? profile.profile.sell_barn_slug ?? null : null
        ranchId = profile.status === 'ok' ? profile.profile.ranch_id ?? null : null
      }
      return (
        <Suspense fallback={<JobsViewSkeleton />}>
          <MarketsViewBody selectedCounty={county} lots={lots} followed={followed} signedIn={!!user} homeFips={homeFips} supabase={supabase} sellBarn={sellBarn} ranchId={ranchId} />
        </Suspense>
      )
    }
    case 'hay':
      if (!flagEnabled('marketplace')) return null
      return (
        <Suspense fallback={null}>
          <HayViewBody selectedCounty={county} />
        </Suspense>
      )
    case 'drought': {
      const [{ data: latestRow }, { data: nationalMapRow }] = await Promise.all([
        db.from('drought_data').select('week_date, d0, d1, d2, d3, d4').eq('county_id', county.id).order('week_date', { ascending: false }).limit(1).maybeSingle(),
        db.from('official_maps').select('id, map_type, scope, release_date, image_url, source_url').eq('map_type', 'usdm_national').is('scope', null).order('release_date', { ascending: false }).limit(1).maybeSingle(),
      ])
      const latest = latestRow as DroughtReading | null
      const nationalMap = nationalMapRow as OfficialMapRecord | null
      const { gs, ge, pt } = params
      const lfpPromise: Promise<LfpFetchOutcome> = computeLfpEligibility(county.fips, (() => {
        if (gs && ge) return { grazingPeriod: { startDate: gs, endDate: ge } }
        return { grazingPeriod: resolveDefaultGrazingWindow(county.fips, pt) }
      })())
        .then(result => ({ ok: true as const, result }))
        .catch(() => ({ ok: false as const }))
      const precipPromise: Promise<PrecipNormalResult> =
        getPrecipNormal(county.fips, county.lat, county.lon).catch(() => 'data_unavailable' as const)
      // Block 7 (3): the public Weather tab is the destination too. A direct landing on
      // ?view=drought already streamed the seven-day forecast; a tab switch came through here
      // without it (layout commit 3 had left the forecast to Today), so a signed-out person saw
      // the forecast on Today and never on Weather.
      const forecastPromise: Promise<LocalForecast | null> =
        county.lat != null && county.lon != null ? getLocalForecast(county.lat, county.lon).catch(() => null) : Promise.resolve(null)
      const alertsPromise: Promise<ActiveAlert[] | null> =
        county.lat != null && county.lon != null ? getActiveAlerts(county.lat, county.lon).catch(() => null) : Promise.resolve(null)
      return (
        <Suspense fallback={<RainfallPanelSkeleton />}>
          <WeatherViewBody
            selectedCounty={county}
            latest={latest}
            nationalMap={nationalMap}
            user={user}
            lfpPromise={lfpPromise}
            precipPromise={precipPromise}
            forecastPromise={forecastPromise}
            alertsPromise={alertsPromise}
          />
        </Suspense>
      )
    }
  }
}
