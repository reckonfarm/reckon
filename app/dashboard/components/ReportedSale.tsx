import type { LocalAuctionResult } from '@/lib/local-auction-service'
import { DISCOVERY_RADIUS_MI, DISTANCE_BASIS } from '@/lib/barn-geo'

// ─── The words for a sale, shared (Block 7C; the block itself left in Block 65) ─
// The "Reported sale" block that stood under the hero is gone: Markets now
// names its barn on one line under the bunches (BarnLine) and keeps receipts
// and the USDA link inside "More". What stays here are the words two pages
// share — the honest line for a read with no sale to report, and the scope a
// sale is named with — so the morning page and Markets cannot drift apart.

const fmtDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const NO_LOCAL_LINE = `No reporting auction within ${DISCOVERY_RADIUS_MI} ${DISTANCE_BASIS} of the county center`

/** The honest line for a read with no sale to report — one set of words, here and on the morning page. */
export function noSaleLine(result: Exclude<LocalAuctionResult, { status: 'ok' }>): string {
  if (result.status === 'data_unavailable') return 'Auction data temporarily unavailable — check back shortly.'
  if (result.status === 'no_coverage') return `${NO_LOCAL_LINE} — Montana barns today, expanding.`
  return `No recent sale reported at ${result.barnName} (${result.town}) — last sale ${fmtDate(result.lastSale)}. Montana barns run lighter summer schedules.`
}
/** Local report · Regional reference · Preferred sale barn — the scope word a sale is named with. */
export function saleScope(result: { pinned: boolean; beyondHaul: boolean }): string {
  return result.pinned ? 'Preferred sale barn' : result.beyondHaul ? 'Regional reference' : 'Local report'
}
