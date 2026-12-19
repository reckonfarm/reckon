import { createClient } from '@/lib/supabase-server'
import { getHourlyForecast, type LocalForecast } from '@/lib/nws'
import { getRainLedger, ranchGauges, gaugeDay } from '@/lib/rain/queries'
import type { PrecipNormalResult } from '@/lib/precip-normal'
import type { ForecastPoint } from '@/lib/weather/point'
import { RANCH_TZ } from '@/lib/jobs/format'
import { inSeason } from '@/lib/weather/seasons'
import { ranchDayNow, pushedWeek } from '@/lib/weather/check-clock'
import { hayingWindow, frostNights, sprayHours, rainAgainstNormal, iceMornings, coldAndWind, snowThisWeek, pickLines, type ReadLine, type Read } from '@/lib/weather/reads'
import Disclosure from '@/app/components/ui/Disclosure'
import { Card } from '@/app/components/ui/Card'
import { EYEBROW } from '@/app/components/ui/Eyebrow'

// ─── This week on my ground (Block 44; by season, Block 64) ──────────────────
// Only what matters this time of year, at most three lines. A line is in season
// or it is not on the page — PK's dates are in lib/weather/seasons.ts, judged on
// the ranch's own day. In winter: Ice, Cold, Snow. Rain on my ground shows only
// when someone has recorded a reading this season; nothing here asks for one.
// With nothing to say the section is not on the page at all. Each line is a day
// or a number; its arithmetic is one tap away. Nothing new is fetched — the
// hourly forecast is read only while spraying is in season.

export default async function WeatherReads({ lat: countyLat, lon: countyLon, forecastPromise, pointPromise = null, precipPromise }: { lat: number; lon: number; forecastPromise: Promise<LocalForecast | null>; pointPromise?: Promise<ForecastPoint | null> | null; precipPromise: Promise<PrecipNormalResult> }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const [forecast, point, precip, rain] = await Promise.all([
    forecastPromise.catch(() => null),
    (pointPromise ?? Promise.resolve(null)).catch(() => null),
    precipPromise.catch(() => null),
    user ? getRainLedger(supabase).catch(() => null) : Promise.resolve(null),
  ])
  const day = await ranchDayNow(forecast?.periods[0]?.startTime, RANCH_TZ)
  const week = await pushedWeek(day)
  const periods = week?.periods ?? forecast?.periods ?? []
  const on = { haying: inSeason('haying', day), spraying: inSeason('spraying', day), frost: inSeason('frost', day), winter: inSeason('winter', day) }
  // Block 74: the hours are for the same point the week is — the ranch's own spot when it has one.
  const lat = point?.lat ?? countyLat, lon = point?.lon ?? countyLon
  const hours = on.spraying ? await getHourlyForecast(lat, lon).catch(() => null) : null
  const normal = precip && typeof precip === 'object' ? precip.ytdNormal : null

  const rest: ReadLine[] = []
  const add = (key: string, word: string, read: Read | null) => { if (read) rest.push({ key, word, read }) }
  if (on.winter) { add('ice', 'Ice', iceMornings(periods, day)); add('cold', 'Cold', coldAndWind(periods, day)); add('snow', 'Snow', snowThisWeek(periods, day)) }
  if (on.haying) add('haying', 'Haying', hayingWindow(periods, day))
  if (on.frost) add('frost', 'Frost', frostNights(periods, day))
  if (on.spraying) add('spray', 'Spraying', sprayHours(hours ?? []))
  // Rain on my ground only when a reading exists this season. With none the line is gone.
  // Block 74: ONE gauge against the normal, named; the others beside it. Rain is never added across gauges.
  const gauges = rain ? ranchGauges(rain) : null
  const rainLine: ReadLine | null = gauges
    ? { key: 'rain', word: 'Rain on my ground', read: rainAgainstNormal(gauges.main, normal, gauges.others.map(g => ({ name: g.name, inches: g.inches, last: gaugeDay(g.last) }))) }
    : null
  const reads = pickLines(rainLine, rest)
  if (reads.length === 0) return null
  return (
    <section aria-labelledby="wx-reads-h" data-audit="weather-reads" data-day={day} data-week={week?.said ?? ''}>
      <h2 id="wx-reads-h" className={`${EYEBROW} !text-ink ${point ? 'mb-1' : 'mb-3'}`}>This week on my ground</h2>
      {point && <p className="mb-3 font-dm-sans text-[16px] text-ink" data-audit="reads-for" data-scope={point.scope} data-point={forecast ? `${forecast.lat.toFixed(4)},${forecast.lon.toFixed(4)}` : ''}>{point.label}</p>}
      <Card shadow="none" className="divide-y divide-forest-green/10 px-5 py-1">
        {reads.map(r => (
          <div key={r.key} className="py-3" data-audit={`read-${r.key}`}>
            <p className="font-dm-sans text-[17px] text-ink"><span className="font-semibold">{r.word}</span> · <span data-audit={`read-${r.key}-line`}>{r.read.line}</span></p>
            {r.read.beside?.map(b => <p key={b} className="mt-0.5 font-dm-sans text-[15px] text-secondary-ink" data-audit={`read-${r.key}-beside`}>{b}</p>)}
            {r.read.why.length > 0 && (
              <Disclosure title="How" audit={`read-${r.key}-why`} className="mt-1" summary="">
                <ul className="font-dm-sans text-[15px] text-ink">{r.read.why.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </Disclosure>
            )}
          </div>
        ))}
      </Card>
    </section>
  )
}
