import { Suspense } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Card } from '@/app/components/ui/Card'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import WeatherGlyph from '@/app/dashboard/components/WeatherGlyph'
import { BandLine } from '@/app/dashboard/components/LocalAuctionCard'
import { noSaleLine, saleScope } from '@/app/dashboard/components/ReportedSale'
import { getRecentRain } from '@/lib/weather/recent-rain'
import { readMorningWeather } from '@/lib/weather/morning'
import type { LocalAuctionResult } from '@/lib/local-auction-service'
import { heldForecast, heldSale, heldNews, heldAge, HOLD as HELD_FOR, FORECAST_OLD_HOLDS } from '@/lib/morning/held'
import { holdFor, ageWords, ageMinutes, ageNow, heldStore } from '@/lib/held'
import { newsAge } from '@/lib/age'
import { reportUrl, saleAge } from '@/lib/market-scope'
import { getPlaceNumbers } from '@/lib/morning/place'
import { fmtDay } from '@/lib/jobs/format'
import type { CountyRow } from '@/lib/morning/county'
import type { HeldForecast } from '@/lib/morning/held'
import { getLocalForecast, getHourlyForecast } from '@/lib/nws'
import { forecastPoint, forCounty } from '@/lib/weather/point'
import { countyLabel } from '@/lib/county-label'

// ─── The morning page's sections (Block 51, ruling 2) ────────────────────────
// Weather, cattle, news — and, signed in, the ranch's own three numbers. Every
// one is a server component: its first number is in the HTML the server sends,
// never fetched by the browser afterwards. Each sits in its own Suspense so a
// slow source holds only its own box, and each read is raced against a
// deadline so a hung source becomes its honest line instead of a box that
// outlives the page.
//
// Block 51b: the three public reads come from a copy held per county and
// shared by every visitor (lib/morning/held.ts). A copy older than it should
// ever be says how old it is, beside the number's own as-of. The place numbers
// are the ranch's and are read fresh, every time, through its own client.
//
// Nothing here explains itself. A number, the word that names it, and the day
// it is good through when that changes what it means.

const DEADLINE_MS = 4_000
function within<T>(p: Promise<T>, fallback: T, ms: number = DEADLINE_MS): Promise<T> {
  return Promise.race([p.catch(() => fallback), new Promise<T>(r => setTimeout(() => r(fallback), ms))])
}
const dayWord = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const inches = (n: number) => `${n.toFixed(2)} in`
const shortTown = (t: string) => t.replace(/,\s*[A-Z]{2}$/, '')

// Reserved heights: a box holds its place while it streams, so nothing under
// it moves when it lands (the Repeat-feeding button once climbed the page).
// Measured at 390 and at 320 (the narrow phone wraps more), not guessed.
const HOLD = { place: 'min-h-[132px]', weather: 'min-h-[320px] min-[360px]:min-h-[268px]', cattle: 'min-h-[430px] min-[360px]:min-h-[392px]', news: 'min-h-[428px] min-[360px]:min-h-[358px]' }
const Hold = ({ h }: { h: string }) => <div className={`${h} rounded-xl border border-rule bg-surface`} aria-hidden />
const HEAD = `${EYEBROW} !text-ink`
const GO = 'relative -my-3 inline-flex min-h-[48px] items-center gap-1 font-dm-sans text-[16px] font-semibold text-forest-green'

// ── Weather ──────────────────────────────────────────────────────────────────
// Block 74 (ruling 2): signed in on the ranch's own county, the forecast is for the
// ranch's own spot (lib/weather/point.ts) and the card says so. That copy is held by
// its point in lib/nws.ts, the way the strip under the ranch map has always read it —
// never in the county-keyed copies every visitor shares (lib/morning/held.ts is public
// only). Same NWS grid cell as the county centre: the county's shared copy, one fetch.
async function ranchForecast(lat: number, lon: number): Promise<HeldForecast | null> {
  const [forecast, hours] = await Promise.all([getLocalForecast(lat, lon).catch(() => null), getHourlyForecast(lat, lon).catch(() => null)])
  if (!forecast && !hours) return null
  return { value: { forecast, hours }, readAt: forecast?.readAt ?? new Date().toISOString() } as HeldForecast
}

async function MorningWeather({ county, href, ranch = null }: { county: CountyRow; href: string; ranch?: { supabase: SupabaseClient; userId: string } | null }) {
  const { lat, lon } = county
  const point = await within(forecastPoint({ county, supabase: ranch?.supabase ?? null, userId: ranch?.userId ?? null, homeFips: ranch ? county.fips : null }), null, 2_500)
    ?? (lat != null && lon != null ? { lat, lon, scope: 'county' as const, label: forCounty(county.name) } : null)
  const own = point != null && point.scope === 'ranch' && (point.lat !== lat || point.lon !== lon)
  const [held, rain] = await Promise.all([
    point == null ? null : own ? within(ranchForecast(point.lat, point.lon), null) : within(heldForecast(county.fips, point.lat, point.lon), null),
    lat == null || lon == null ? null : within(getRecentRain(county.fips, lat, lon), null),
  ])
  const w = readMorningWeather(held?.value.forecast ?? null, held?.value.hours ?? null)
  const hold = await holdFor(HELD_FOR.forecast)
  const old = held ? heldAge(held.readAt, hold) : null
  // Three hours on (eighteen holds) a forecast is old news, and says so where it is read first.
  const ageMin = held ? ageMinutes(held.readAt) : 0
  const tooOld = held != null && ageMin * 60 > hold * FORECAST_OLD_HOLDS
  const any = w.now != null || w.high != null || w.low != null || w.days.length > 0
  return (
    <section aria-labelledby="morning-weather-h" data-audit="morning-weather" data-source={any ? 'nws' : 'none'} data-read-at={held?.readAt ?? ''} data-held-store={heldStore()} data-scope={point?.scope ?? ''} data-point={held?.value.forecast ? `${held.value.forecast.lat.toFixed(4)},${held.value.forecast.lon.toFixed(4)}` : ''}>
      <Card shadow="none" className={`${HOLD.weather} px-4 py-3`}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="morning-weather-h" className={HEAD}>Weather</h2>
          <a href={href} className={GO} data-audit="morning-weather-link">Weather <span aria-hidden>›</span></a>
        </div>
        {point && any && <p className="font-dm-sans text-[16px] text-ink" data-audit="morning-weather-for">{point.label}</p>}
        {!any && <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="morning-weather-none">The forecast is not available right now.</p>}
        {any && tooOld && <p className="mt-1 font-dm-sans text-[17px] font-semibold text-amber-900" data-audit="morning-forecast-old">This forecast is {ageWords(ageMin)} old.</p>}
        {w.now && (
          <div className="mt-1 flex items-center gap-4">
            <p className="font-dm-sans text-[52px] font-semibold leading-none tabular-nums text-ink" data-audit="morning-now-temp">{w.now.temp}°</p>
            <div className="min-w-0 font-dm-sans text-[17px] leading-snug text-ink">
              <p className="font-semibold" data-audit="morning-now-sky">{w.now.sky}</p>
              {w.now.wind && <p data-audit="morning-now-wind">Wind {w.now.wind}</p>}
            </div>
          </div>
        )}
        {(w.high != null || w.low != null) && (
          <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="morning-today">
            {w.high != null && <>High <span className="font-semibold tabular-nums">{w.high}°</span></>}
            {w.high != null && w.low != null && ' · '}
            {w.low != null && <>Low <span className="font-semibold tabular-nums">{w.low}°</span></>}
          </p>
        )}
        {w.days.length > 0 && (
          <ul className="mt-2 grid grid-cols-3 gap-2" data-audit="morning-days">
            {w.days.map(d => (
              <li key={d.key} className="min-w-0 rounded-lg bg-forest-green/[0.04] px-2 py-2 text-center font-dm-sans text-[17px] leading-tight text-ink" title={d.sky}>
                <span className="flex items-center justify-center gap-1.5 font-semibold"><WeatherGlyph kind={d.icon} size={22} />{d.label}</span>
                <span className="mt-1 block tabular-nums">{d.high != null ? `${d.high}°` : ''}{d.high != null && d.low != null ? '/' : ''}{d.low != null ? `${d.low}°` : ''}</span>
              </li>
            ))}
          </ul>
        )}
        {rain ? (
          <p className="mt-2 grid grid-cols-2 gap-2 font-dm-sans text-[17px] leading-tight text-ink" data-audit="morning-rain" data-source="acis">
            <span><span className="font-semibold tabular-nums" data-audit="morning-rain-24">{inches(rain.last24)}</span> <span className="whitespace-nowrap">rain · 24 hr</span></span>
            {rain.last7 != null && <span><span className="font-semibold tabular-nums" data-audit="morning-rain-7">{inches(rain.last7)}</span> <span className="whitespace-nowrap">rain · 7 days</span></span>}
          </p>
        ) : (
          <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="morning-rain" data-source="none">Rain totals are not available right now.</p>
        )}
        {(rain || w.now || old || (point && any)) && (
          <p className="mt-1 font-dm-sans text-[14px] text-secondary-ink" data-audit="morning-asof">
            {/* Block 74: which point the forecast is for — the ranch's own spot, or the county. The rain totals are always the county's. */}
            {point && any && <><span className="text-ink" data-audit="morning-weather-for">{point.label}</span>{(rain || w.now) && ' · '}</>}
            {rain && <>{point?.scope === 'ranch' ? `${countyLabel(county.name)} rain` : 'Rain'} through {dayWord(rain.through)}</>}{rain && w.now && ' · '}{w.now && <>NWS forecast, {w.now.hour} hour</>}{old && <span data-audit="morning-weather-age"> · {old}</span>}
          </p>
        )}
      </Card>
    </section>
  )
}

// ── Cattle ───────────────────────────────────────────────────────────────────
// The nearest barn's latest sale. A barn's report, named as a barn's report:
// its name, its sale date, how far it is and what kind of reference that makes
// it, the Report link, and up to four steer weight classes — the classes the
// read carries a change from the sale before for. The rows are Markets' own
// BandLine, so a thin band looks thin here exactly as it does there.
const NO_SALE: LocalAuctionResult = { status: 'data_unavailable' }
// Block 60 (ruling 3): the barn line carries the sale's day AND its age, always.
// Past this many days the card says in words that nothing newer was reported.
const NO_SALE_SINCE_DAYS = 8
async function MorningCattle({ county, href }: { county: CountyRow; href: string }) {
  const held = await within(heldSale(county.fips), null)
  const result = held?.value ?? NO_SALE
  const now = await ageNow()
  const old = held ? heldAge(held.readAt, await holdFor(HELD_FOR.sale), now) : null
  const age = result.status === 'ok' ? saleAge(shortTown(result.town), result.saleDate, now) : null
  return (
    <section aria-labelledby="morning-cattle-h" data-audit="morning-cattle" data-status={result.status}>
      <Card shadow="none" className={`${HOLD.cattle} px-4 py-3`}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="morning-cattle-h" className={HEAD}>Cattle</h2>
          <a href={href} className={GO} data-audit="morning-cattle-link">Markets <span aria-hidden>›</span></a>
        </div>
        {result.status !== 'ok' ? (
          <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="morning-cattle-none">{noSaleLine(result)}</p>
        ) : (
          <>
            <p className="mt-1 font-dm-sans text-[17px] font-semibold leading-snug text-ink" data-audit="morning-barn">
              {result.barnName} · {dayWord(result.saleDate)}{age && Number.isFinite(age.days) && <> · <span data-audit="morning-sale-age" data-days={age.days}>{age.when}</span></>}
            </p>
            <p className="font-dm-sans text-[16px] text-secondary-ink" data-audit="morning-sale-facts">
              ~{result.miles} mi · {saleScope(result)}{old && <span data-audit="morning-sale-read"> · {old}</span>}{' · '}
              <a href={reportUrl(result.slugId)} target="_blank" rel="noopener noreferrer"
                aria-label={`USDA AMS report ${result.slugId} — opens in a new tab`}
                className="relative -my-3 inline-flex min-h-[48px] items-center font-semibold text-forest-green underline underline-offset-2" data-audit="report-link">
                Report ↗
              </a>
            </p>
            {result.emptyReport && (
              <p className="font-dm-sans text-[16px] font-semibold text-amber-900" data-audit="morning-sale-empty">
                No feeder cattle sold {dayWord(result.emptyReport)} — last sale {dayWord(result.saleDate)}
              </p>
            )}
            {/* 54c put a late sale's age in words; the age is on the barn line now (Block 60), so this
                line says the other thing a late sale means: nothing newer has been reported. */}
            {age && age.days > NO_SALE_SINCE_DAYS && (
              <p className={`font-dm-sans text-[16px] font-semibold ${age.stale ? 'text-amber-900' : 'text-ink'}`} data-audit="sale-age" data-stale={age.stale ? 'true' : 'false'} data-days={age.days}>No sale reported since {age.on}.</p>
            )}
            <p className={`${EYEBROW} mt-1`}>Feeder steers · $/cwt</p>
            <ul className="mt-1 divide-y divide-forest-green/[0.08] border-t border-forest-green/[0.08]" data-audit="morning-prices">
              {result.bands.slice(0, 4).map(b => <BandLine key={b.band} cls="Steers" b={b} bare />)}
            </ul>
          </>
        )}
      </Card>
    </section>
  )
}

// ── News ─────────────────────────────────────────────────────────────────────
// Three headlines: headline, source, link — and when they were read (54c).
// The as-of is the snapshot's last good run, not this copy's: a late job shows
// as an older number here, and past twelve hours as a sentence.
async function MorningNews({ county }: { county: CountyRow }) {
  const held = await within(heldNews(county.state), null)
  const items = held?.value.items ?? []
  const asOf = held ? held.value.asOf ?? held.readAt : null
  const age = newsAge(asOf, await ageNow())
  return (
    <section aria-labelledby="morning-news-h" data-audit="morning-news" data-count={items.length} data-read-at={held?.readAt ?? ''} data-as-of={asOf ?? ''}>
      <Card shadow="none" className={`${HOLD.news} px-4 py-3`}>
        <h2 id="morning-news-h" className={HEAD}>News</h2>
        {items.length === 0 ? (
          <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="morning-news-none">
            {held ? 'No cattle-country headlines right now.' : 'Headlines are not available right now.'}
          </p>
        ) : (
          <ul className="mt-1 divide-y divide-forest-green/10">
            {items.map(item => (
              <li key={item.link}>
                <a href={item.link} target="_blank" rel="noopener noreferrer" className="block min-h-[48px] py-2" data-audit="morning-news-row">
                  <span className="block font-dm-sans text-[17px] font-semibold leading-snug text-ink">{item.title}</span>
                  <span className="mt-0.5 block font-dm-sans text-[14px] text-secondary-ink">{item.source}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {age && items.length > 0 && (
          <p className={age.old ? 'font-dm-sans text-[17px] font-semibold text-amber-900' : 'font-dm-sans text-[14px] text-secondary-ink'} data-audit="morning-news-age" data-old={age.old ? 'true' : 'false'}>{age.line}</p>
        )}
      </Card>
    </section>
  )
}

// ── Your place (signed in) ───────────────────────────────────────────────────
// Bales on hand, what was fed yesterday, the last rain reading — each only when
// the record has something behind it. A ranch with none of the three has no
// section at all — unless it has no record of any kind, which says so once.
async function MorningPlace({ supabase }: { supabase: SupabaseClient }) {
  const n = await within(getPlaceNumbers(supabase), { onHand: null, fedYesterday: null, lastRain: null, nothingYet: false })
  // Block 53: a ranch with nothing on the record at all — the first Today a new
  // person sees — says so and offers the one control that starts it.
  if (!n.onHand && !n.fedYesterday && !n.lastRain && n.nothingYet) return (
    <section aria-labelledby="morning-place-h" data-audit="morning-place-empty">
      <Card shadow="none" className="px-4 py-3">
        <h2 id="morning-place-h" className={HEAD}>Your place</h2>
        <p className="mt-1 font-dm-sans text-[17px] text-ink">Nothing recorded yet.</p>
        <a href="/today?record=hay_fed" className="mt-3 inline-flex min-h-[56px] w-full items-center justify-center rounded-lg bg-forest-green px-4 font-dm-sans text-[17px] font-semibold text-cream" data-audit="place-first-record">Record a feeding</a>
      </Card>
    </section>
  )
  if (!n.onHand && !n.fedYesterday && !n.lastRain) return null
  const bales = (b: number) => `${b.toLocaleString('en-US')} ${b === 1 ? 'bale' : 'bales'}`
  return (
    <section aria-labelledby="morning-place-h" data-audit="morning-place">
      <Card shadow="none" className={`${HOLD.place} px-4 py-3`}>
        <h2 id="morning-place-h" className={HEAD}>Your place</h2>
        <ul className="mt-1 font-dm-sans text-[17px] leading-snug text-ink">
          {n.onHand && (
            <li className="py-1" data-audit="place-on-hand">
              <a href="/ranch/hay" className="-my-2 inline-flex min-h-[48px] flex-wrap items-center gap-x-2" data-audit="place-on-hand-link">
                {/* Block 66: "about" when the usual is in the number; the day it stopped, when a usual has gone unanswered. */}
                <span>{n.onHand.about && 'about '}<span className="font-semibold tabular-nums">{bales(n.onHand.bales)}</span> on hand</span>
                <span className="text-[14px] text-secondary-ink">{n.onHand.stalledAsOf ? `as of ${dayWord(n.onHand.stalledAsOf)}` : `counted ${dayWord(n.onHand.countedOn)}`}</span>
              </a>
            </li>
          )}
          {n.fedYesterday && (
            <li className="py-1" data-audit="place-fed-yesterday">
              <span className="font-semibold tabular-nums">{bales(n.fedYesterday.bales)}</span> fed yesterday
            </li>
          )}
          {n.lastRain && (
            <li className="py-1" data-audit="place-last-rain">
              <span className="font-semibold tabular-nums">{inches(n.lastRain.inches)}</span> last rain
              <span className="text-[14px] text-secondary-ink"> · {fmtDay(n.lastRain.ts).replace(/,\s*\d{4}$/, '')}{n.lastRain.place ? ` · ${n.lastRain.place}` : ''}</span>
            </li>
          )}
        </ul>
      </Card>
    </section>
  )
}

/** The signed-in top of Today: the ranch's own numbers, in a box that holds its place while it streams. */
export function MorningPlaceSection({ supabase }: { supabase: SupabaseClient }) {
  return <Suspense fallback={<Hold h={HOLD.place} />}><MorningPlace supabase={supabase} /></Suspense>
}

/**
 * Weather · Cattle · News for one county. `own` = the county is the person's
 * own default (the ranch's home county), so the links go to the bare tab;
 * otherwise they carry the county, so Markets and Weather open on the same one.
 */
export function MorningPublic({ county, own = false, ranch = null }: { county: CountyRow; own?: boolean; /** Signed in: the ranch whose own spot the forecast is for, on its own county. */ ranch?: { supabase: SupabaseClient; userId: string } | null }) {
  const q = own ? '' : `?fips=${county.fips}`
  return (
    <div className="space-y-3" data-audit="morning-public" data-fips={county.fips}>
      <Suspense fallback={<Hold h={HOLD.weather} />}><MorningWeather county={county} href={`/weather${q}`} ranch={own ? ranch : null} /></Suspense>
      <Suspense fallback={<Hold h={HOLD.cattle} />}><MorningCattle county={county} href={`/markets${q}`} /></Suspense>
      <Suspense fallback={<Hold h={HOLD.news} />}><MorningNews county={county} /></Suspense>
    </div>
  )
}
