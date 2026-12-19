import Link from 'next/link'
import SaleDots from './SaleDots'
import {
  arrow, signed, usd, usdAbout, saleAgeWords, ROW_DOTS, BUNCH_DOTS, COMPARE_RADIUS_MI,
  type BarnRow, type BoardTotal, type BunchRow,
} from '@/lib/markets/board'
import type { ClassRow } from '@/lib/markets/board-read'
import { THIN_HEAD_THRESHOLD } from '@/lib/market-scope'

// ─── The Markets board (Block 65) ────────────────────────────────────────────
// PK, Dec 16, 2026: a person gets what he came for in ten to fifteen seconds —
// what mine are worth, and where to sell them. It reads like the stock apps he
// likes: the total big, each bunch its own row with what it is worth and how
// much that moved, a small strip of dots for the last sales.
//
// What typing disappeared: none. Visible immediately: the total, each bunch's
// worth and move, the barn and its age. On tap: where to sell, and the last
// eight sales. Deleted: the big chart, the changes section, the standing barn
// picker.
//
// A move is an arrow, a sign and a color — never the color alone.

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const tone = (n: number) => (Math.round(n) === 0 ? 'text-secondary-ink' : n > 0 ? 'text-up' : 'text-down')

function Move({ n, className = '', audit }: { n: number; className?: string; audit: string }) {
  return (
    <span className={`font-semibold tabular-nums ${tone(n)} ${className}`} data-audit={audit} data-move={Math.round(n)}>
      {arrow(n) && <span aria-hidden>{arrow(n)} </span>}{signed(n)}
    </span>
  )
}

/** 1 — THE TOTAL: what his followed cattle are worth, and how much that moved since the sale before. */
export function BoardTotalBlock({ total }: { total: BoardTotal }) {
  return (
    <div data-audit="markets-total-block">
      <p className="type-main-number text-ink" data-audit="markets-total" data-value={total.value ?? ''}>
        {total.value == null ? 'No price' : total.approx ? `about $${(Math.round(total.value / 1000) * 1000).toLocaleString('en-US')}` : usd(total.value)}
      </p>
      {total.move != null && (
        <p className="font-dm-sans text-[16px] text-secondary-ink" data-audit="markets-total-move">
          <Move n={total.move} audit="markets-total-move-n" /> since {total.since ? day(total.since) : 'the sale before'}
        </p>
      )}
      {total.priced < total.total && (
        <p className="font-dm-sans text-[16px] text-ink" data-audit="markets-priced-count">{total.priced} of {total.total} bunches priced</p>
      )}
    </div>
  )
}

/** 2 — HIS BUNCHES: one row each. The whole row opens the bunch — where would they bring the most. */
export function BunchRows({ rows, barnDate, audit = 'bunch-rows' }: { rows: BunchRow[]; barnDate: string | null; audit?: string }) {
  if (rows.length === 0) return null
  return (
    <ul className="divide-y divide-rule border-y border-rule" data-audit={audit}>
      {rows.map(r => (
        <li key={r.lotId}>
          <Link href={`/markets?lot=${r.lotId}`} className="block min-h-[56px] py-1.5 hover:bg-forest-green/[0.03]" data-audit="bunch-row" data-id={r.lotId} data-priced={r.value != null ? 'true' : 'false'}>
            <span className="flex items-baseline justify-between gap-3 font-dm-sans text-[17px] text-ink">
              <span className="min-w-0 truncate font-semibold" data-audit="bunch-name">{r.name}</span>
              <span className="shrink-0 font-semibold tabular-nums" data-audit="bunch-worth" data-value={r.value ?? ''}>
                {r.value == null ? 'No price' : r.thin ? usdAbout(r.value) : usd(r.value)}
              </span>
            </span>
            <span className="flex items-center justify-between gap-3 font-dm-sans text-[15px] text-secondary-ink">
              <span className="flex min-w-0 items-center gap-2">
                <span className="min-w-0 truncate" data-audit="bunch-detail">{r.detail}{r.asOf && barnDate && r.asOf !== barnDate ? ` · ${day(r.asOf)} sale` : ''}</span>
                {r.unit && <SaleDots dots={r.dots.slice(-ROW_DOTS)} unit={r.unit} />}
              </span>
              <span className="shrink-0">
                {r.move != null ? <Move n={r.move} audit="bunch-move" />
                  : r.thin ? <span className="font-semibold text-amber-900" data-audit="bunch-thin">thin</span>
                  : null}
              </span>
            </span>
            {/* Block 74 (F-039): the worth names the row it was priced from — the bracket and the head sold in it. */}
            {r.pricedFrom && <span className="block truncate font-dm-sans text-[15px] text-secondary-ink" data-audit="bunch-priced-from">Priced from {r.pricedFrom}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** With no bunch on the page: steers and heifers at 500–600 lb at the barn, with their dots. */
export function ClassRows({ rows }: { rows: ClassRow[] }) {
  if (rows.length === 0) return null
  return (
    <ul className="divide-y divide-rule border-y border-rule" data-audit="class-rows">
      {rows.map(r => (
        <li key={r.cls} className="py-1.5" data-audit="class-row" data-class={r.cls}>
          <span className="flex items-baseline justify-between gap-3 font-dm-sans text-[17px] text-ink">
            <span className="font-semibold">{r.cls} · 500–600 lb</span>
            <span className="shrink-0 font-semibold tabular-nums" data-audit="class-price">${r.price.toFixed(2)}<span className="font-normal text-secondary-ink">/cwt</span></span>
          </span>
          <span className="flex items-center justify-between gap-3 font-dm-sans text-[15px] text-secondary-ink">
            <SaleDots dots={r.dots.slice(-ROW_DOTS)} unit="cwt" />
            <span className="shrink-0">
              {r.move != null ? <span className={`font-semibold tabular-nums ${tone(r.move)}`} data-audit="class-move">{arrow(r.move) && <span aria-hidden>{arrow(r.move)} </span>}{r.move === 0 ? '$0.00' : `${r.move > 0 ? '+' : '−'}$${Math.abs(r.move).toFixed(2)}`}</span>
                : r.thin ? <span className="font-semibold text-amber-900">thin</span> : null}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Tap a bunch: where would they bring the most. Numbers and miles — never a word about which barn to use. */
export function BarnRows({ rows, head, fixture = false }: { rows: BarnRow[]; head: number; fixture?: boolean }) {
  return (
    <section aria-labelledby="barns-h" data-audit="barn-compare" data-fixture={fixture ? 'true' : 'false'}>
      <h2 id="barns-h" className="font-dm-sans text-[15px] font-medium text-secondary-ink">Barns within {COMPARE_RADIUS_MI} miles · highest price first</h2>
      {rows.length === 0
        ? <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="barn-compare-none">No barn within {COMPARE_RADIUS_MI} miles reports its sales here.</p>
        : (
          <ul className="mt-1 divide-y divide-rule border-y border-rule">
            {rows.map(r => {
              const age = saleAgeWords(r.saleDate)
              return (
                <li key={r.slug} className="py-2 font-dm-sans" data-audit="barn-row" data-slug={r.slug} data-own={r.own ? 'true' : 'false'} data-recent={r.recent ? 'true' : 'false'} data-thin={r.thin ? 'true' : 'false'}>
                  <div className="flex items-baseline justify-between gap-3 text-[17px] text-ink">
                    <span className="min-w-0">
                      <span className="font-semibold" data-audit="barn-name">{r.barn}</span>
                      {r.own && <span className="ml-2 whitespace-nowrap rounded-full border border-forest-green/30 px-2 py-0.5 text-[14px] font-medium text-forest-green" data-audit="barn-own">Your barn</span>}
                    </span>
                    {r.recent && r.price != null
                      ? <span className="shrink-0 font-semibold tabular-nums" data-audit="barn-price">${r.price.toFixed(2)}<span className="font-normal text-secondary-ink">/{r.unit === 'cwt' ? 'cwt' : 'head'}</span></span>
                      : <span className="shrink-0 text-secondary-ink" data-audit="barn-no-sale">No recent sale</span>}
                  </div>
                  <p className="flex items-baseline justify-between gap-3 text-[15px] text-secondary-ink">
                    <span>
                      <span data-audit="barn-miles">~{r.miles.toLocaleString('en-US')} mi</span> · <span data-audit="barn-date">{r.recent ? '' : 'last sale '}{age.on}</span> · <span className={age.old ? 'font-semibold text-amber-900' : ''}>{age.when}</span>
                    </span>
                    {r.recent && r.head != null && (
                      <span className="shrink-0" data-audit="barn-head">
                        {r.head.toLocaleString('en-US')} head sold{r.thin && <span className="ml-1 font-semibold text-amber-900" data-audit="barn-thin"> · thin</span>}
                      </span>
                    )}
                  </p>
                  {r.perHead != null && r.bunch != null && (
                    <p className={`text-[16px] font-semibold tabular-nums ${tone(r.bunch)}`} data-audit="barn-diff">
                      {arrow(r.bunch) && <span aria-hidden>{arrow(r.bunch)} </span>}
                      <span data-audit="barn-per-head">{signed(r.perHead)} a head</span> · {signed(r.bunch)} on {head.toLocaleString('en-US')} head
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      {rows.some(r => r.thin) && <p className="mt-1 font-dm-sans text-[14px] text-secondary-ink">thin: under {THIN_HEAD_THRESHOLD} head sold</p>}
    </section>
  )
}

/** Under the barns: this class at his barn, the last eight sales as dots, the price on the newest. */
export function BunchSales({ row, barn }: { row: BunchRow; barn: string }) {
  const dots = row.dots.slice(-BUNCH_DOTS)
  if (dots.length === 0 || !row.unit) return null
  const last = dots[dots.length - 1]
  return (
    <section aria-labelledby="bunch-sales-h" data-audit="bunch-sales">
      <h2 id="bunch-sales-h" className="font-dm-sans text-[15px] font-medium text-secondary-ink">{barn} · last {dots.length} {dots.length === 1 ? 'sale' : 'sales'}</h2>
      <div className="mt-2 flex items-center gap-3 overflow-hidden">
        <SaleDots dots={dots} unit={row.unit} size="bunch" audit="bunch-sale-dots" />
        <p className="shrink-0 font-dm-sans text-[17px] font-semibold tabular-nums text-ink" data-audit="bunch-sales-newest">
          ${last.price.toFixed(2)}<span className="font-normal text-secondary-ink">/{row.unit === 'cwt' ? 'cwt' : 'head'}</span>
          <span className="block text-[15px] font-normal text-secondary-ink">{day(last.date)}</span>
        </p>
      </div>
    </section>
  )
}
