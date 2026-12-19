import { priceLotAt, type LotValuation, type Match, type MatchOnly } from '../herd-estimate'
import { ageDays, type MarsPriceRow, type RankedBarn } from '../barn-geo'
import { isThin } from '../market-scope'
import { LOT_CLASS_LABELS, lotLabel, lotToMarsKey, type Lot } from '../herd'

// ─── The Markets board (Block 65) — what mine are worth, and where to sell ───
//
// PURE, and no server imports, so a harness can lock it without a database.
//
// Nothing here prices a bunch a new way. A bunch's worth is lib/herd-estimate's
// figure at HIS barn — the barn the page names on its one barn line. Everything
// else on the board is that same match read somewhere else:
//   · the sale before, at his barn        → the move on the row
//   · his barn's earlier sales            → the dots
//   · another barn's sale, last 21 days   → the rows under "where to sell"
// "The same match" is literal: the same commodity and the same weight bracket
// (or the same class average, when his barn had no row in the bracket). A barn
// that sold a different bracket is not compared, and a pinned bracket that did
// not sell is no price — never a class average standing in for it.
//
// The page shows prices, dates, head and miles. It never says where to send
// them.

/** Barns this far out (straight-line miles from the county center) are offered for comparison. PK, Block 65. */
export const COMPARE_RADIUS_MI = 250
/** A barn's sale older than this is "No recent sale" in the comparison. PK, Block 65. */
export const COMPARE_DAYS = 21
/** At most this many barns under a bunch. PK, Block 65. */
export const COMPARE_MAX_BARNS = 5
/** A report older than this says so in words. PK, Block 65. */
export const OLD_REPORT_DAYS = 8
/** Dots on a row · dots under a bunch · rows on the first screen. PK, Block 65. */
export const ROW_DOTS = 6
export const BUNCH_DOTS = 8
export const FIRST_SCREEN_ROWS = 4

export interface SaleReport { slug_id: string; report_date: string; rows: MarsPriceRow[] }
/** One sale, as a dot: what the class brought that day. Open when thin. */
export interface Dot { date: string; price: number; head: number | null; thin: boolean }

const shortDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`)
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

/** "today" · "yesterday" · "6 days ago" — and whether the report is old enough to say so in words. */
export function saleAgeWords(reportDate: string, nowMs: number = Date.now()): { on: string; when: string; days: number; old: boolean } {
  const days = ageDays(reportDate, nowMs)
  const when = !Number.isFinite(days) ? 'date unknown' : days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  return { on: shortDay(reportDate), when, days, old: days > OLD_REPORT_DAYS }
}

/** A barn's sales, newest first: the report it carries, then its history, one per day. */
export function barnReports(barn: RankedBarn, history: SaleReport[] | null): SaleReport[] {
  const byDay = new Map<string, SaleReport>()
  for (const h of history ?? []) if (h.slug_id === barn.slug_id && !byDay.has(h.report_date)) byDay.set(h.report_date, h)
  byDay.set(barn.report_date, { slug_id: barn.slug_id, report_date: barn.report_date, rows: barn.rows })
  return [...byDay.values()].sort((a, b) => b.report_date.localeCompare(a.report_date))
}

/** What a later read must match to be the same thing a bunch was priced off. */
export function pinOf(source: { commodity: string | null; bracket?: { lo: number; hi: number } | null }): MatchOnly {
  return { commodity: source.commodity, bracket: source.bracket ?? null }
}

/** The bunch's sales at one barn — every report where the pinned match sold, oldest first. */
function pinnedSales(lot: Lot, barn: RankedBarn, reports: SaleReport[], pin: MatchOnly, basis: 'cwt' | 'head'): { report: SaleReport; m: Match }[] {
  const out: { report: SaleReport; m: Match }[] = []
  for (const report of reports) {
    const m = priceLotAt(lot, barn, report, pin)
    if (m && m.source.price_basis === basis) out.push({ report, m })
  }
  return out.sort((a, b) => a.report.report_date.localeCompare(b.report.report_date))
}

// ─── One bunch on the first screen ───────────────────────────────────────────

export interface BunchRow {
  lotId: string
  name: string
  /** "Steers · 180 head · 550 lb" — class only when the bunch has a name of its own. */
  detail: string
  value: number | null
  /** Priced off fewer reported head than the floor: the worth is "about", and it has no move. */
  thin: boolean
  /** Why there is no price — or, priced, a note on how (an earlier report, a class average). */
  reason: string | null
  /** Dollars the bunch moved since the sale before; null when there is no sale before to read. */
  move: number | null
  /** The sale before, its day. */
  since: string | null
  /** The sale the worth is read off. */
  asOf: string | null
  unit: 'cwt' | 'head' | null
  price: number | null
  /** A slaughter price: salvage, never breeding value. */
  cull: boolean
  /** The bunch's sales at his barn, oldest first — every one it has; a surface takes the last six or eight. */
  dots: Dot[]
  /** Block 74 (F-039): the row the worth was priced from — "550–600 lb · 79 head", or "class average · 79 head" with no row in the bracket. Null unpriced. */
  pricedFrom: string | null
  /** Block 74 (ruling 7): what $1 per cwt is worth on this bunch — head × its weight in cwt. Null when it is not priced by the cwt or has no weight. */
  perCwtDollar: number | null
}

/** "550–600 lb · 79 head" — the bracket a worth was priced from and the head sold in it. */
export function pricedFromWords(source: { bracket?: { lo: number; hi: number } | null; head_count: number | null }): string {
  const row = source.bracket ? `${source.bracket.lo.toLocaleString('en-US')}–${source.bracket.hi.toLocaleString('en-US')} lb` : 'class average'
  return source.head_count != null ? `${row} · ${source.head_count.toLocaleString('en-US')} head` : row
}

/** What a dollar a hundredweight means on a bunch: head × weight ÷ 100. Worked from head and weight, no new data. */
export function perCwtDollar(lot: Lot): number | null {
  const w = lotToMarsKey(lot).avgWeightLb
  return w == null || !(w > 0) || !(lot.head_count > 0) ? null : Math.round(lot.head_count * (w / 100))
}

export function bunchDetail(lot: Lot): string {
  const w = lotToMarsKey(lot).avgWeightLb
  return [
    lot.name?.trim() ? LOT_CLASS_LABELS[lot.class] : null,
    `${lot.head_count.toLocaleString('en-US')} head`,
    w == null ? 'no weight set' : `${Math.round(w).toLocaleString('en-US')} lb`,
  ].filter(Boolean).join(' · ')
}

export function bunchRow(lot: Lot, v: LotValuation | undefined, barn: RankedBarn | null, history: SaleReport[] | null): BunchRow {
  const base: BunchRow = {
    lotId: lot.id, name: lotLabel(lot), detail: bunchDetail(lot),
    value: null, thin: false, reason: v?.reason ?? 'No price', move: null, since: null, asOf: null, unit: null, price: null, cull: false, dots: [], pricedFrom: null, perCwtDollar: null,
  }
  const s = v?.source
  if (!v || v.value == null || !s || !barn) return base
  const sales = pinnedSales(lot, barn, barnReports(barn, history), pinOf(s), s.price_basis).filter(x => x.report.report_date <= s.report_date)
  const dots: Dot[] = sales.map(x => ({ date: x.report.report_date, price: x.m.source.avg_price, head: x.m.source.head_count, thin: isThin(x.m.source.head_count) }))
  const before = sales.filter(x => x.report.report_date < s.report_date).at(-1) ?? null
  const comparable = !v.thin && before != null && !isThin(before.m.source.head_count)
  return {
    ...base,
    value: v.value, thin: v.thin, reason: v.reason, asOf: s.report_date,
    unit: s.price_basis, price: s.avg_price, cull: s.cull,
    move: comparable ? v.value - before!.m.value : null,
    since: comparable ? before!.report.report_date : null,
    dots,
    pricedFrom: pricedFromWords(s),
    perCwtDollar: s.price_basis === 'cwt' ? perCwtDollar(lot) : null,
  }
}

// ─── The total ───────────────────────────────────────────────────────────────

export interface BoardTotal {
  /** The priced bunches' worth, summed; null when none is priced. */
  value: number | null
  /** A thin bunch is in the sum, so the sum is "about". */
  approx: boolean
  priced: number
  total: number
  /** Only when every priced bunch has a move — a total never moves on half its bunches. */
  move: number | null
  /** The one day every move is measured from, when they share one. */
  since: string | null
}

export function boardTotal(rows: BunchRow[]): BoardTotal {
  const priced = rows.filter(r => r.value != null)
  const moved = priced.filter(r => r.move != null)
  const all = priced.length > 0 && moved.length === priced.length
  const days = new Set(moved.map(r => r.since))
  return {
    value: priced.length ? priced.reduce((n, r) => n + (r.value ?? 0), 0) : null,
    approx: priced.some(r => r.thin),
    priced: priced.length,
    total: rows.length,
    move: all ? moved.reduce((n, r) => n + (r.move ?? 0), 0) : null,
    since: all && days.size === 1 ? [...days][0] : null,
  }
}

// ─── Where would they bring the most ─────────────────────────────────────────

export interface BarnRow {
  slug: string
  barn: string
  town: string
  miles: number
  own: boolean
  /** The sale the price is read off — or, with no recent sale, the barn's last one. */
  saleDate: string
  days: number
  /** False: no sale of this class and bracket in COMPARE_DAYS — "No recent sale", no price. */
  recent: boolean
  price: number | null
  unit: 'cwt' | 'head' | null
  head: number | null
  thin: boolean
  /** Against his own barn, dollars a head and for the whole bunch; null on his own row, on a thin row, and when his barn has no price to stand against. */
  perHead: number | null
  bunch: number | null
}

/**
 * One row per barn within COMPARE_RADIUS_MI, highest price first, COMPARE_MAX_BARNS
 * at most; a barn with no sale of this class and bracket in COMPARE_DAYS goes last
 * with no price. `pin` is what his own barn priced the bunch off; without one, the
 * nearest barn that sold the bunch sets the bracket and nothing is differenced.
 */
export function compareBarns(input: {
  lot: Lot
  ownSlug: string | null
  barns: RankedBarn[]
  history: SaleReport[] | null
  own: { value: number; price: number; thin: boolean; pin: MatchOnly; basis: 'cwt' | 'head' } | null
  nowMs?: number
}): BarnRow[] {
  const { lot, ownSlug, history, own } = input
  const nowMs = input.nowMs ?? Date.now()
  const w = lotToMarsKey(lot).avgWeightLb
  if (w == null) return []
  const barns = input.barns.filter(b => b.miles <= COMPARE_RADIUS_MI || b.slug_id === ownSlug)
    .filter((b, i, arr) => arr.findIndex(x => x.slug_id === b.slug_id) === i)
    .sort((a, b) => a.miles - b.miles)

  // What every barn is read against: his own barn's match, else the nearest barn's that sold the bunch at all.
  let pin = own?.pin ?? null
  let basis = own?.basis ?? null
  if (!pin) {
    for (const b of barns) {
      const first = barnReports(b, history).filter(r => ageDays(r.report_date, nowMs) <= COMPARE_DAYS).map(r => priceLotAt(lot, b, r)).find(Boolean)
      if (first) { pin = pinOf(first.source); basis = first.source.price_basis; break }
    }
  }

  const rows: BarnRow[] = barns.map(b => {
    const reports = barnReports(b, history)
    const sales = pin && basis ? pinnedSales(lot, b, reports, pin, basis) : []
    const latest = sales.filter(x => ageDays(x.report.report_date, nowMs) <= COMPARE_DAYS).at(-1) ?? null
    const isOwn = b.slug_id === ownSlug
    if (!latest) {
      const last = sales.at(-1)?.report.report_date ?? reports[0]?.report_date ?? b.report_date
      return { slug: b.slug_id, barn: b.barn_name, town: b.town, miles: b.miles, own: isOwn, saleDate: last, days: ageDays(last, nowMs), recent: false, price: null, unit: null, head: null, thin: false, perHead: null, bunch: null }
    }
    const s = latest.m.source
    const thin = isThin(s.head_count)
    const differenced = !isOwn && own != null && !own.thin && !thin
    return {
      slug: b.slug_id, barn: b.barn_name, town: b.town, miles: b.miles, own: isOwn,
      saleDate: latest.report.report_date, days: ageDays(latest.report.report_date, nowMs), recent: true,
      price: s.avg_price, unit: s.price_basis, head: s.head_count, thin,
      perHead: differenced ? Math.round(s.price_basis === 'cwt' ? (s.avg_price - own!.price) * (w / 100) : s.avg_price - own!.price) : null,
      bunch: differenced ? latest.m.value - own!.value : null,
    }
  })

  const priced = rows.filter(r => r.recent).sort((a, b) => (b.price ?? 0) - (a.price ?? 0) || a.miles - b.miles)
  const none = rows.filter(r => !r.recent).sort((a, b) => a.miles - b.miles)
  const ordered = [...priced, ...none]
  const kept = ordered.slice(0, COMPARE_MAX_BARNS)
  const mine = ordered.find(r => r.own)
  if (mine && !kept.includes(mine)) kept[kept.length - 1] = mine   // his own barn is never the one cut
  return kept
}

// ─── What a check may hand the comparison (off production only) ──────────────
// Two barns no database holds, built from the bunch's own match so they are the
// same class and bracket by construction: one whose only sale is 30 days old
// (priced ABOVE every real barn, so if it were compared it would lead the list),
// and one that sold 12 head two days ago. The page paints data-fixture on the
// list, so a check proves it is reading them before it reads them.
export function fixtureBarns(lot: Lot, own: { price: number; pin: MatchOnly; basis: 'cwt' | 'head'; marsClass: string | null }, nowMs: number = Date.now()): RankedBarn[] {
  const w = lotToMarsKey(lot).avgWeightLb
  const day = (back: number) => new Date(nowMs - back * 86_400_000).toISOString().slice(0, 10)
  const row = (price: number, head: number): MarsPriceRow => ({
    commodity: own.pin.commodity ?? null, class: (own.marsClass ?? '').split('|')[0] || null, frame: null,
    price_unit: own.basis === 'cwt' ? 'Per Cwt' : 'Per Unit', avg_weight: w, avg_weight_min: null, avg_weight_max: null,
    avg_price: price, avg_price_min: price, avg_price_max: price, head_count: head,
    receipts: null, receipts_week_ago: null, receipts_year_ago: null, lot_desc: null,
    weight_break_low: own.pin.bracket?.lo ?? null, weight_break_high: own.pin.bracket?.hi ?? null,
  })
  const barn = (slug: string, name: string, miles: number, back: number, price: number, head: number): RankedBarn => ({
    slug_id: slug, barn_name: name, town: 'Fixture, MT', miles, report_date: day(back), age_days: back, fresh: back <= 10, row_count: 1, rows: [row(price, head)],
  })
  return [
    barn('fixture-old', 'Fixture barn, old sale', 61, 30, own.price + 25, 60),
    barn('fixture-thin', 'Fixture barn, 12 head', 62, 2, own.price + 10, 12),
  ]
}

// ─── The basis a price stands on (moved here from the old "Your cattle" card) ─
/** A replacement or breeding bunch priced off a feeder or slaughter row says what the price is — and is not. */
export function basisLine(lot: Lot, cull: boolean): string | null {
  if (cull) return `${lot.class === 'bulls' ? 'Slaughter bull' : 'Slaughter cow'} reference — not a breeding value`
  if (lot.purpose !== 'replacements' && lot.purpose !== 'breeding') return null
  const cls = lot.class === 'heifers' ? 'Feeder heifer' : lot.class === 'steers' || lot.class === 'yearlings' ? 'Feeder steer' : `${LOT_CLASS_LABELS[lot.class]} market`
  return `${cls} reference — not a breeding value`
}

// ─── Money, as the board says it ─────────────────────────────────────────────
export const usd = (n: number) => `$${Math.round(Math.abs(n)).toLocaleString('en-US')}`
/** A thin bunch's worth: "about $430k", never to the dollar. */
export const usdAbout = (n: number) => (Math.abs(n) >= 10_000 ? `about $${Math.round(n / 1000).toLocaleString('en-US')}k` : `about $${(Math.round(n / 100) * 100).toLocaleString('en-US')}`)
/** "+$1,980" · "−$1,980" · "$0" — the sign is in the words, never in the color alone. */
export const signed = (n: number) => (Math.round(n) === 0 ? '$0' : `${n > 0 ? '+' : '−'}${usd(n)}`)
export const arrow = (n: number) => (Math.round(n) === 0 ? '' : n > 0 ? '▲' : '▼')
