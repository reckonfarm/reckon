import type { NWSPeriod, NWSHour } from '@/lib/nws'
import { RANCH_TZ } from '@/lib/jobs/format'
import { ICE_NIGHT_F, NO_THAW_F } from '@/lib/weather/seasons'

// ─── What only we can say from the weather we already pull (Blocks 44, 64) ───
// Pure reads over the NWS periods and hours. Each returns the answer AND the
// arithmetic behind it, so the screen paints the line and keeps the reasons one
// tap away. Nothing here calls a service, and nothing here knows the season —
// lib/weather/seasons.ts holds PK's dates and the section decides what shows.
//
// A read is null when there is nothing in hand to say it from: the line is left
// off the page. A part NWS gives no number for is left out of its line. Never a
// zero, never a guess.

const DRY_POP = 20      // a day with at most this chance of rain counts as dry
const HAY_TEMP = 60     // °F — below this the cut does not cure
const FROST = 32
const SPRAY_MPH = 10    // wind at or under this: spray

const dayName = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: RANCH_TZ, weekday: 'short' })
const hourName = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeZone: RANCH_TZ, hour: 'numeric' }).replace(' ', ' ')
const mph = (s: string): number | null => { const m = s.match(/(\d+)(?:\s*to\s*(\d+))?/); return m ? Number(m[2] ?? m[1]) : null }

export interface Read {
  line: string
  why: string[]
  /** Days from today to the first day the line names; null when it names none. Orders the lines when more than three are in season. */
  day: number | null
  /** Block 74: what stands beside the line without a tap — the ranch's other gauges, each with its own number and day. */
  beside?: string[]
}

// NWS stamps every period in the place's own clock, so a day is read off the string.
const dateOf = (iso: string) => iso.slice(0, 10)
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000)
const weekdayOf = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })
/** A day as a person says it: the weekday, and "next Wednesday" once the week comes back round to today's name. */
const sayDay = (date: string, today: string) => `${daysBetween(today, date) >= 7 ? 'next ' : ''}${weekdayOf(date)}`
const deg = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(n)}°`
/** Stretches apart from each other are set off by commas: "Friday through Sunday, Tuesday". */
const runs = (xs: string[]) => xs.join(', ')

/** Consecutive days as stretches: ["2026-12-18","2026-12-19","2026-12-21"] → [[18,19],[21]]. */
function stretches(dates: string[]): string[][] {
  const out: string[][] = []
  for (const d of [...new Set(dates)].sort()) {
    const run = out[out.length - 1]
    if (run && daysBetween(run[run.length - 1], d) === 1) run.push(d); else out.push([d])
  }
  return out
}
const sayStretches = (dates: string[], today: string) => runs(stretches(dates).map(r =>
  r.length === 1 ? sayDay(r[0], today) : r.length === 2 ? `${sayDay(r[0], today)} and ${sayDay(r[1], today)}` : `${sayDay(r[0], today)} through ${sayDay(r[r.length - 1], today)}`))

const usable = (periods: NWSPeriod[]) => periods.filter(p => p.startTime && p.endTime && Number.isFinite(p.temperature))

// ── Winter: ice, cold, snow (Block 64, ruling 2) ─────────────────────────────

/**
 * Which mornings this week need ice chopped, and whether it thaws in between.
 * An ice morning follows a night at or below ICE_NIGHT_F; a no-thaw day never
 * gets above NO_THAW_F. It names mornings. It never gives a thickness — the app
 * cannot know a tank.
 */
export function iceMornings(periods: NWSPeriod[], today: string): Read | null {
  const ps = usable(periods)
  const nights = ps.filter(p => !p.isDaytime)
  if (nights.length === 0) return null
  const days = ps.filter(p => p.isDaytime)
  const highOf = new Map(days.map(d => [dateOf(d.startTime), d.temperature]))
  // The morning a night ends on is the morning the tank is frozen.
  const ice = nights.filter(n => n.temperature <= ICE_NIGHT_F).map(n => dateOf(n.endTime))
  const noThaw = days.filter(d => d.temperature <= NO_THAW_F).map(d => dateOf(d.startTime))

  const why = [
    ...nights.map(n => `${n.name}: low ${deg(n.temperature)}${n.temperature <= ICE_NIGHT_F ? ` — ice ${sayDay(dateOf(n.endTime), today)} morning` : ''}`),
    ...days.filter(d => d.temperature <= NO_THAW_F).map(d => `${d.name}: high ${deg(d.temperature)} — no thaw`),
    `An ice morning follows a night at ${ICE_NIGHT_F}° or colder. A no-thaw day never gets above ${NO_THAW_F}°.`,
  ]
  if (ice.length === 0) return { line: 'No ice-making nights this week', why, day: null }

  const one = new Set(ice).size === 1
  const parts = [`Chop ice ${sayStretches(ice, today)}${one ? ' morning' : ''}`]
  if (noThaw.length > 0) parts.push(`no thaw ${sayStretches(noThaw, today)}`)
  // "Thaws" is only said when every ice day's high is in hand and above the line.
  else if ([...new Set(ice)].every(d => highOf.has(d))) parts.push(one ? 'thaws by afternoon' : 'thaws each afternoon')
  return { line: parts.join(' · '), why, day: Math.max(0, daysBetween(today, [...ice].sort()[0])) }
}

/** The night a period is, as a person says it. */
function sayNight(p: NWSPeriod, today: string): string {
  if (/^overnight$/i.test(p.name)) return 'overnight'
  const start = dateOf(p.startTime)
  return start === today ? 'tonight' : `${sayDay(start, today)} night`
}

const gustOf = (p: NWSPeriod): number | null => { const m = /gusts as high as (\d+) mph/i.exec(p.detailedForecast); return m ? Number(m[1]) : null }
const chillOf = (p: NWSPeriod): number | null => { const m = /wind chill values as low as (-?\d+)/i.exec(p.detailedForecast); return m ? Number(m[1]) : null }

/** The lowest low of the week and its night; the windiest day and its speed. */
export function coldAndWind(periods: NWSPeriod[], today: string): Read | null {
  const ps = usable(periods)
  const nights = ps.filter(p => !p.isDaytime)
  const coldest = nights.reduce<NWSPeriod | null>((a, n) => (a == null || n.temperature < a.temperature ? n : a), null)
  // Wind is NWS's own: the top of the range it gives for a period, and the gust when it names one.
  const winds = ps.map(p => ({ p, mph: mph(p.windSpeed), gust: gustOf(p) })).filter((w): w is { p: NWSPeriod; mph: number; gust: number | null } => w.mph != null)
  const windiest = winds.reduce<(typeof winds)[number] | null>((a, w) => (a == null || Math.max(w.mph, w.gust ?? 0) > Math.max(a.mph, a.gust ?? 0) ? w : a), null)
  if (!coldest && !windiest) return null

  const parts: string[] = []
  if (coldest) parts.push(`Coldest ${sayNight(coldest, today)} · ${deg(coldest.temperature)}`)
  if (windiest) {
    const day = sayDay(dateOf(windiest.p.startTime), today)
    const speed = `${windiest.mph} mph${windiest.gust != null && windiest.gust > windiest.mph ? `, gusts ${windiest.gust}` : ''}`
    parts.push(`${coldest ? 'windiest' : 'Windiest'} ${dateOf(windiest.p.startTime) === today ? 'today' : day} · ${speed}`)
  }
  const why = [
    ...nights.map(n => { const c = chillOf(n); return `${n.name}: low ${deg(n.temperature)}${c != null ? `, wind chill as low as ${deg(c)}` : ''}` }),
    ...winds.map(w => `${w.p.name}: wind ${w.p.windSpeed}${w.gust != null ? `, gusts ${w.gust} mph` : ''}`),
    'Lows and wind are the NWS forecast for the county center. Wind is the top of the range NWS gives.',
  ]
  const firstDay = [coldest ? dateOf(coldest.startTime) : null, windiest ? dateOf(windiest.p.startTime) : null].filter((d): d is string => d != null).sort()[0]
  return { line: parts.join(' · '), why, day: Math.max(0, daysBetween(today, firstDay)) }
}

/**
 * NWS's own snow amount for a period, in inches, as the most it names — or null
 * when it gives none. "1 to 3 inches" is 3; "less than half an inch" is 0.5;
 * "little or no snow accumulation" is 0.
 */
export function snowAmount(detailed: string): number | null {
  if (/little or no snow accumulation/i.test(detailed)) return 0
  const m = /snow accumulation of ([^.]+?) (?:possible|expected)/i.exec(detailed)
  if (!m) return null
  const said = m[1].toLowerCase()
  const range = /(\d+(?:\.\d+)?) to (\d+(?:\.\d+)?) inch/.exec(said)
  if (range) return Number(range[2])
  if (/half an inch/.test(said)) return 0.5
  if (/\b(an|one) inch/.test(said)) return 1
  const n = /(\d+(?:\.\d+)?) inch/.exec(said)
  return n ? Number(n[1]) : null
}
const sayInches = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} in`

/** The week's expected snow in one number and the days it falls. */
export function snowThisWeek(periods: NWSPeriod[], today: string): Read | null {
  const ps = periods.filter(p => p.startTime)
  if (ps.length === 0) return null
  const snow = ps.filter(p => /snow|flurr/i.test(p.shortForecast))
  if (snow.length === 0) return { line: 'No snow this week', why: ['No period of the NWS forecast for the county center names snow.'], day: null }
  const amounts = snow.map(p => ({ p, inches: snowAmount(p.detailedForecast) }))
  const given = amounts.filter((a): a is { p: NWSPeriod; inches: number } => a.inches != null)
  const days = snow.map(p => dateOf(p.startTime))
  const parts = [`Snow ${dateOf(snow[0].startTime) === today && new Set(days).size === 1 ? 'today' : sayStretches(days, today)}`]
  if (given.length > 0) {
    const total = given.reduce((s, a) => s + a.inches, 0)
    // NWS names amounts only for the first few days: the number says how far it reaches.
    const lastGiven = dateOf(given[given.length - 1].p.startTime), lastSnow = [...days].sort()[days.length - 1]
    const reach = lastGiven < lastSnow ? ` through ${sayDay(lastGiven, today)}` : ''
    parts.push(total > 0 ? `up to ${sayInches(total)}${reach}` : `little or none${reach}`)
  }
  const why = [
    ...amounts.map(a => `${a.p.name}: ${a.p.shortForecast}${a.inches == null ? ' — NWS gives no amount yet' : a.inches === 0 ? ' — little or none' : ` — up to ${sayInches(a.inches)}`}`),
    ...(given.length > 0 ? ['The number adds up the most NWS names for each period that has an amount.'] : []),
    'Snow is the NWS forecast for the county center, in its own words.',
  ]
  return { line: parts.join(' · '), why, day: Math.max(0, daysBetween(today, [...days].sort()[0])) }
}

// ── Growing season: haying, frost, spraying (Block 44) ───────────────────────

/** The longest run of dry, warm days in the forecast — a cut can cure in it. */
export function hayingWindow(periods: NWSPeriod[], today: string): Read | null {
  const days = usable(periods).filter(p => p.isDaytime)
  if (days.length === 0) return null
  let best: NWSPeriod[] = [], run: NWSPeriod[] = []
  for (const d of days) {
    const dry = (d.precipProbability ?? 0) <= DRY_POP && d.temperature >= HAY_TEMP
    if (dry) run.push(d); else run = []
    if (run.length > best.length) best = [...run]
  }
  const why = days.map(d => `${dayName(d.startTime)}: ${d.temperature}°, ${d.precipProbability ?? 0}% rain${(d.precipProbability ?? 0) <= DRY_POP && d.temperature >= HAY_TEMP ? ' — dry' : ''}`)
  why.push(`A dry day is ${DRY_POP}% rain or less and ${HAY_TEMP}° or warmer.`)
  if (best.length < 3) return { line: best.length === 0 ? 'No dry day in the next week' : `${best.length} dry ${best.length === 1 ? 'day' : 'days'} at most, not a window`, why, day: null }
  return { line: `${dayName(best[0].startTime)}–${dayName(best[best.length - 1].startTime)} · ${best.length} dry days`, why, day: Math.max(0, daysBetween(today, dateOf(best[0].startTime))) }
}

/** The first night at or under freezing — and snow, only when the forecast names it. */
export function frostNights(periods: NWSPeriod[], today: string): Read | null {
  const ps = usable(periods)
  const nightsAll = ps.filter(p => !p.isDaytime)
  if (nightsAll.length === 0) return null
  const frost = nightsAll.find(p => p.temperature <= FROST) ?? null
  const snow = ps.find(p => /snow/i.test(p.shortForecast)) ?? null
  const why = [...nightsAll.map(p => `${p.name}: ${p.temperature}°`), `Frost is ${FROST}° or under; snow is the forecast's own word.`]
  const parts = [frost ? `Frost ${sayNight(frost, today)} · ${deg(frost.temperature)}` : 'No frost in the next week']
  if (snow) parts.push(`snow ${sayDay(dateOf(snow.startTime), today)}`)
  const first = [frost, snow].filter((p): p is NWSPeriod => p != null).map(p => dateOf(p.startTime)).sort()[0]
  return { line: parts.join(' · '), why, day: first ? Math.max(0, daysBetween(today, first)) : null }
}

/** Today's hours calm enough to spray, as ranges. */
export function sprayHours(hours: NWSHour[]): Read | null {
  if (hours.length === 0) return null
  const today = hours.slice(0, 24)
  const calm = today.map(h => ({ h, ok: (mph(h.windSpeed) ?? 0) <= SPRAY_MPH }))
  const ranges: string[] = []
  let start: NWSHour | null = null, last: NWSHour | null = null
  for (const c of calm) {
    if (c.ok) { if (!start) start = c.h; last = c.h }
    else if (start && last) { ranges.push(`${hourName(start.startTime)}–${hourName(last.endTime)}`); start = null; last = null }
  }
  if (start && last) ranges.push(`${hourName(start.startTime)}–${hourName(last.endTime)}`)
  const why = today.map(h => `${hourName(h.startTime)}: ${h.windSpeed}${h.windDirection ? ` ${h.windDirection}` : ''}`)
  why.push(`Calm is ${SPRAY_MPH} mph or under.`)
  return { line: ranges.length ? `${ranges.join(', ')} under ${SPRAY_MPH} mph` : `Nothing under ${SPRAY_MPH} mph today`, why, day: 0 }
}

/**
 * ONE gauge this season against the county normal to date (Block 74, ruling 1).
 * Rain is never added across gauges; the others stand beside it, each with its
 * own number and the day it was last read.
 */
export function rainAgainstNormal(gauge: { name: string; inches: number; readings: number }, normalYtd: number | null, others: { name: string; inches: number; last: string }[] = []): Read {
  const rec = gauge.inches.toFixed(2)
  const beside = others.map(g => `${g.name} gauge · ${g.inches.toFixed(2)} in · last read ${g.last}`)
  const readings = `${gauge.readings} ${gauge.readings === 1 ? 'reading' : 'readings'} at ${gauge.name} this season.`
  if (normalYtd == null) return { line: `${gauge.name} gauge · ${rec} in · normal unknown`, why: [readings, 'No normal for the county to date.'], day: null, beside }
  const diff = gauge.inches - normalYtd
  return {
    line: `${gauge.name} gauge · ${rec} in · normal ${normalYtd.toFixed(2)}`,
    why: [readings, `Normal is the county's 30-year normal to today's date (NOAA / ACIS).`, `${rec} − ${normalYtd.toFixed(2)} = ${diff >= 0 ? '+' : '−'}${Math.abs(diff).toFixed(2)} in`],
    day: null,
    beside,
  }
}

// ── What shows (Block 64, rulings 1 and 3) ───────────────────────────────────

export interface ReadLine { key: string; word: string; read: Read }
export const MAX_LINES = 3

/**
 * At most three. Rain on my ground first when it is there; the rest keep their
 * order (Ice, Cold, Snow in winter) while they fit, and when more than three
 * are in season the ones with the nearest day in them stay, nearest first.
 */
export function pickLines(rain: ReadLine | null, rest: ReadLine[]): ReadLine[] {
  const room = MAX_LINES - (rain ? 1 : 0)
  const kept = rest.length <= room ? rest
    : rest.map((r, i) => ({ r, i })).sort((a, b) => (a.r.read.day ?? Infinity) - (b.r.read.day ?? Infinity) || a.i - b.i).slice(0, room).map(x => x.r)
  return rain ? [rain, ...kept] : kept
}
