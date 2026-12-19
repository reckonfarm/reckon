// ─── Markets board harness (Block 65) — the pure half, locked without a database ─
// lib/markets/board.ts reads a bunch at another barn, or at the sale before, the
// SAME way lib/herd-estimate priced it: same commodity, same weight bracket. This
// locks that, the 21-day window, the thin rule, the arithmetic, and the order.
//
//   npx tsx scripts/markets-board-harness.ts
import { estimateHerd } from '../lib/herd-estimate'
import type { MarsPriceRow, RankedBarn, ResolveResult } from '../lib/barn-geo'
import type { Lot } from '../lib/herd'
import { boardTotal, bunchRow, perCwtDollar, compareBarns, fixtureBarns, pinOf, saleAgeWords, type SaleReport } from '../lib/markets/board'

let failures = 0, n = 0
function check(name: string, pass: boolean, detail: string) { n++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name} — ${detail}`); if (!pass) failures++ }

const NOW = Date.parse('2026-12-16T18:00:00Z')
const row = (cls: string, lo: number, hi: number, price: number, head: number, extra: Partial<MarsPriceRow> = {}): MarsPriceRow => ({
  commodity: 'Feeder Cattle', class: cls, frame: 'Medium and Large', price_unit: 'Per Cwt', avg_weight: (lo + hi) / 2, avg_weight_min: null, avg_weight_max: null,
  avg_price: price, avg_price_min: price - 5, avg_price_max: price + 5, head_count: head, receipts: null, receipts_week_ago: null, receipts_year_ago: null, lot_desc: null,
  weight_break_low: lo, weight_break_high: hi, ...extra,
})
const barn = (slug: string, name: string, miles: number, date: string, rows: MarsPriceRow[]): RankedBarn => ({ slug_id: slug, barn_name: name, town: `${name}, MT`, miles, report_date: date, age_days: 0, fresh: true, row_count: rows.length, rows })
const lot = (over: Partial<Lot> = {}): Lot => ({ id: 'L1', class: 'steers', head_count: 180, avg_weight: 575, weight_unit: 'lb', frame: 'Medium and Large', weaned: true, sale_windows: [], created_at: '2026-08-10T00:00:00Z', updated_at: '2026-08-10T00:00:00Z', ...over } as Lot)

// His barn (A) sold 550–600 steers at $400 off 80 head on Dec 10, and at $410 on Dec 3.
const A = barn('A', 'Home barn', 95, '2026-12-10', [row('Steers', 550, 600, 400, 80), row('Steers', 500, 550, 460, 40), row('Heifers', 550, 600, 370, 50)])
const B = barn('B', 'Far barn', 124, '2026-12-15', [row('Steers', 550, 600, 412, 60), row('Steers', 500, 550, 470, 90)])
const C = barn('C', 'Thin barn', 96, '2026-12-02', [row('Steers', 550, 600, 430, 5)])
const D = barn('D', 'Other bracket barn', 140, '2026-12-14', [row('Steers', 500, 550, 480, 70)])
const E = barn('E', 'Too far barn', 320, '2026-12-14', [row('Steers', 550, 600, 500, 70)])
const history: SaleReport[] = [
  { slug_id: 'A', report_date: '2026-12-03', rows: [row('Steers', 550, 600, 410, 70)] },
  { slug_id: 'A', report_date: '2026-11-26', rows: [row('Heifers', 550, 600, 365, 30)] },                 // no steers that week
  { slug_id: 'A', report_date: '2026-11-19', rows: [row('Steers', 550, 600, 395, 12)] },                  // thin
  { slug_id: 'B', report_date: '2026-12-08', rows: [row('Steers', 550, 600, 405, 60)] },
]
const resolved = (local: RankedBarn[]): ResolveResult => ({ county_fips: '30069', county_name: 'Petroleum County', centroid: { lat: 47, lon: -108 }, tier: 'local', local, nearest_comp: null, ranked: local, stale: [], summary: '' })

const L = lot()
const est = estimateHerd({ lots: [L] }, resolved([A]), history.filter(h => h.slug_id === 'A'))
const v = est.perLot[0]
check('the worth is the estimate\'s, at his barn: 180 head × 575 lb × $400/cwt = $414,000, bracket 550–600', v.value === 414_000 && v.source?.bracket?.lo === 550 && v.source.bracket.hi === 600, `${v.value} · ${JSON.stringify(v.source?.bracket)}`)

const r = bunchRow(L, v, A, history)
check('the move is against the sale before that sold this bracket: $400 vs $410 on Dec 3 = −$10,350', r.move === -10_350 && r.since === '2026-12-03', `${r.move} since ${r.since}`)
check('the dots are his barn\'s sales of this class and bracket, oldest first — a week with no steers is no dot, a thin sale is an open one', r.dots.map(d => d.date).join() === '2026-11-19,2026-12-03,2026-12-10' && r.dots[0].thin && !r.dots[2].thin, r.dots.map(d => `${d.date}${d.thin ? '°' : ''}`).join(' '))

// Block 74 (F-039): the worth names the row it was priced from.
check('the worth names the bracket it was priced from and the head sold in it', /^550–600 lb · \d[\d,]* head$/.test(r.pricedFrom ?? '') && r.pricedFrom === `550–600 lb · ${v.source?.head_count?.toLocaleString('en-US')} head`, r.pricedFrom ?? 'null')
// Block 74 (ruling 7): what a dollar a hundredweight means — head × weight ÷ 100, no new data.
check('every $1 per cwt on 180 head at 575 lb is $1,035; at 550 lb it is $990; with no weight there is no line', r.perCwtDollar === 1_035 && perCwtDollar(lot({ id: 'L3', avg_weight: 550 })) === 990 && perCwtDollar(lot({ id: 'L4', avg_weight: null })) === null, `${r.perCwtDollar} · ${perCwtDollar(lot({ id: 'L3', avg_weight: 550 }))} · ${perCwtDollar(lot({ id: 'L4', avg_weight: null }))}`)
const noWeight = lot({ id: 'L2', avg_weight: null })
const est2 = estimateHerd({ lots: [L, noWeight] }, resolved([A]), history)
const rows2 = [bunchRow(L, est2.perLot[0], A, history), bunchRow(noWeight, est2.perLot[1], A, history)]
const t2 = boardTotal(rows2)
check('a bunch with no weight is a row with no price and a reason; the total counts it out — "1 of 2 bunches priced"', rows2[1].value === null && /No weight set/.test(rows2[1].reason ?? '') && t2.value === 414_000 && t2.priced === 1 && t2.total === 2 && t2.move === -10_350, `${t2.priced} of ${t2.total} · ${t2.value} · ${rows2[1].reason}`)

const own = { value: v.value!, price: v.source!.avg_price, thin: v.thin, pin: pinOf(v.source!), basis: v.source!.price_basis }
const cmp = compareBarns({ lot: L, ownSlug: 'A', barns: [A, B, C, D, E], history, own, nowMs: NOW })
check('one row per barn within 250 miles, highest price first; a barn 320 miles out is not offered', cmp.map(x => x.slug).join() === 'C,B,A,D', cmp.map(x => `${x.slug} ${x.price ?? 'none'}`).join(' · '))
const far = cmp.find(x => x.slug === 'B')!
check('the difference from his own barn is exact: ($412 − $400) × 5.75 = +$69 a head, +$12,420 on the bunch — read in the SAME 550–600 bracket, not the 500–550 one beside it', far.price === 412 && far.perHead === 69 && far.bunch === 12_420, `${far.price} · ${far.perHead} a head · ${far.bunch}`)
const thin = cmp.find(x => x.slug === 'C')!
check('under 20 head sold is thin: the price shows, the per-head dollars do not', thin.thin && thin.price === 430 && thin.perHead === null && thin.bunch === null && thin.head === 5, `${thin.price} off ${thin.head} head · ${thin.perHead}`)
const other = cmp.find(x => x.slug === 'D')!
check('a barn that sold only a different weight bracket is not compared: "No recent sale", no price, listed last', !other.recent && other.price === null && cmp.at(-1)!.slug === 'D', `recent ${other.recent} · ${other.price}`)
const mineRow = cmp.find(x => x.slug === 'A')!
check('his own barn is marked, priced as the worth is, and carries no difference', mineRow.own && mineRow.price === 400 && mineRow.perHead === null && cmp.filter(x => x.own).length === 1, `${mineRow.price} · own ${mineRow.own}`)

const old = compareBarns({ lot: L, ownSlug: 'A', barns: [A, { ...B, report_date: '2026-11-16', rows: B.rows }], history: [], own, nowMs: NOW })
check('a sale 30 days old is past the 21-day window: "No recent sale", its date kept, no price', !old[1].recent && old[1].price === null && old[1].saleDate === '2026-11-16' && old[1].days === 30, `${old[1].saleDate} · ${old[1].days} days · ${old[1].price}`)

const fx = fixtureBarns(L, { ...own, marsClass: v.source!.mars_class }, NOW)
const withFx = compareBarns({ lot: L, ownSlug: 'A', barns: [A, B, ...fx], history, own, nowMs: NOW })
const fo = withFx.find(x => x.slug === 'fixture-old')!, ft = withFx.find(x => x.slug === 'fixture-thin')!
check('the fixture barns are the same class and bracket by construction: the 30-day one has no price though it would have led the list; the 12-head one is thin with no per-head dollars',
  !fo.recent && fo.price === null && fo.days === 30 && ft.recent && ft.thin && ft.head === 12 && ft.price === 410 && ft.perHead === null, `old: ${fo.days} days, ${fo.price} · thin: ${ft.price} off ${ft.head} head, ${ft.perHead}`)

const many = Array.from({ length: 7 }, (_, i) => barn(`M${i}`, `Barn ${i}`, 10 + i, '2026-12-14', [row('Steers', 550, 600, 500 + i, 50)]))
const capped = compareBarns({ lot: L, ownSlug: 'A', barns: [...many, A], history, own, nowMs: NOW })
check('five barns at most, and his own barn is never the one cut', capped.length === 5 && capped.some(x => x.own), capped.map(x => x.slug).join(' '))

const cows = lot({ id: 'L3', class: 'bulls', head_count: 4, avg_weight: 1900 })
const slaughter = (price: number, head: number): MarsPriceRow => row('Bulls', 0, 0, price, head, { commodity: 'Slaughter Cattle', frame: 'N/A', weight_break_low: null, weight_break_high: null, avg_weight: 1900 })
const SA = barn('A', 'Home barn', 95, '2026-12-10', [slaughter(170, 30)]), SB = barn('B', 'Far barn', 124, '2026-12-15', [slaughter(160, 40), row('Steers', 550, 600, 412, 60)])
const ev = estimateHerd({ lots: [cows] }, resolved([SA]), []).perLot[0]
const sc = compareBarns({ lot: cows, ownSlug: 'A', barns: [SA, SB], history: [], own: { value: ev.value!, price: ev.source!.avg_price, thin: ev.thin, pin: pinOf(ev.source!), basis: ev.source!.price_basis }, nowMs: NOW })
check('bulls price off slaughter bulls at both barns — a salvage price, flagged cull — and difference like any class: ($160 − $170) × 19 = −$190 a head', ev.source!.cull && sc[0].slug === 'A' && sc[1].perHead === -190 && sc[1].bunch === -760, `cull ${ev.source!.cull} · ${sc.map(x => `${x.slug} ${x.price} ${x.perHead ?? ''}`).join(' · ')}`)

const a8 = saleAgeWords('2026-12-08', NOW), a9 = saleAgeWords('2026-12-07', NOW), a0 = saleAgeWords('2026-12-16', NOW), a1 = saleAgeWords('2026-12-15', NOW)
check('an age is whole days in words, and a report more than 8 days old says so', a0.when === 'today' && a1.when === 'yesterday' && a8.when === '8 days ago' && !a8.old && a9.when === '9 days ago' && a9.old, `${a0.when} · ${a1.when} · ${a8.when} old:${a8.old} · ${a9.when} old:${a9.old}`)

console.log(failures === 0 ? `\nmarkets-board-harness: ${n} PASS · 0 FAIL` : `\nmarkets-board-harness: ${n - failures} PASS · ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
