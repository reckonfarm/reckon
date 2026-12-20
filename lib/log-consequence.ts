import { movedWho, unnamed, type MovedBunch } from '@/lib/move-line'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getHayLedger, type RunOutVerdict } from './hay/queries'
import { explainOnHand, howLongWithheld, usualRateWords } from './hay/explain'
import { getRainLedger } from './rain/queries'
import { fmtDay, plural, ranchYearStart } from './jobs/format'
import type { ManualEventType } from './manual-log'
import { countsByLot } from './cattle/count-reads'
import { comesUpDifferent, countReceipt, tallyReceipt } from './cattle/counts'

// ─── Every log returns an answer (Block 2C) ───────────────────────────────────
//
// After a manual entry lands, the server says what it MEANT, in place of a
// receipt: the number recorded, then the state it changed, then — only when
// the ledger's own gates pass — what that state implies. Read on the same
// user-scoped client that wrote the row, so the answer is scoped exactly like
// the ledgers on the page. Never invents: a line is present only when the
// number behind it exists; the projection line IS lib/hay/queries' run-out
// verdict (a counted baseline, feeding on ≥5 of the last 14 days, no more than
// 400 days out) and names the basis it rests on — or says the one line. Empty lines array = nothing
// honest to add beyond the receipt the status strip already shows.

export interface Consequence { lines: string[] }

const bales = (n: number) => plural(n, 'bale')
const ranchDay = (key: string) => fmtDay(`${key}T12:00:00-06:00`)
const fmtRate = (r: number) => (r >= 10 ? r.toFixed(0) : r.toFixed(1))

function runOutLine(runOut: RunOutVerdict): string | null {
  if (!runOut.date) return runOut.withheld === 'not_enough_feeding' ? howLongWithheld(runOut) : null
  const b = runOut.basis
  // Block 66: at the usual — he told us the rate, so there is no window to cite.
  if (b.byUsual) { const u = usualRateWords(b); return u.alone ? `About ${plural(runOut.daysLeft, 'feeding day')} left at the usual — ${fmtRate(b.balesPerDay)} bales/day` : `About ${plural(runOut.daysLeft, 'feeding day')} left at ${fmtRate(b.balesPerDay)} bales/day — ${u.words}` }
  return `About ${plural(runOut.daysLeft, 'feeding day')} left at your recent rate — ${fmtRate(b.balesPerDay)} bales/day over the last ${b.windowDays} days (fed on ${b.daysWithEntries} of them)`
}

export async function consequenceFor(
  supabase: SupabaseClient,
  type: ManualEventType,
  payload: Record<string, unknown>,
  placeName: string | null,
  /** Block 68: the entry itself, so a count's trail leaves that count out. */
  self: { id?: string | null; ts?: string | null } = {},
): Promise<Consequence> {
  const lines: string[] = []
  const num = (k: string) => (typeof payload[k] === 'number' && Number.isFinite(payload[k] as number) ? (payload[k] as number) : null)
  const at = placeName ? ` at ${placeName}` : ''

  try {
    switch (type) {
      case 'hay_fed':
      case 'bales_stacked':
      case 'feed_skipped':   // Block 66: a skip moves the balance too — the day reads zero, not the usual
      case 'hay_inventory': {
        const n = type === 'feed_skipped' ? 0 : num(type === 'bales_stacked' ? 'count' : 'bales')
        if (n == null) return { lines }
        // Block 11 (11.12): the receipt was six lines, and the first restated
        // what its own label already said. THE BALANCE LEADS now — the number
        // the entry changed — and the arithmetic behind it follows, one tap
        // away in the receipt's own detail. Nothing is removed; the order is
        // what a man reads at a feed ground with cold hands.
        const ledger = await getHayLedger(supabase, { sinceWithoutBaseline: ranchYearStart() })
        const { onHand, fed, runOut } = ledger.summary
        if (onHand) {
          // 6C: the complete equation, the same one the Hay panel states, ranch-scoped.
          const x = explainOnHand(onHand)
          lines.push(x.balance)
          lines.push(x.shortfall ? `${x.equation} — ${x.shortfall}` : `${x.equation}, ${x.scope}`)
        } else if (type === 'hay_inventory') {
          lines.push(`${bales(n)} on hand as of ${ranchDay(String(payload.as_of ?? ''))}`)
        } else if (fed) {
          lines.push(`${bales(fed.bales)} fed over ${plural(fed.days, 'day')} this season — no stack count yet, so no "remaining"`)
        }
        const r = runOutLine(runOut)
        if (r) lines.push(r)
        return { lines }
      }
      case 'rain': {
        const inches = num('inches')
        if (inches == null) return { lines }
        lines.push(`${inches.toFixed(2)}" recorded${at}`)
        const ledger = await getRainLedger(supabase)
        const placeId = typeof payload.place_id === 'string' ? payload.place_id : null
        // Block 74: a running total belongs to one gauge. A reading given no place is not added to anything.
        const y = placeId ? ledger.places.find(p => p.place_id === placeId)?.ytd ?? null : null
        if (y && y.entries > 1 && placeName) {
          lines.push(`${y.inches.toFixed(2)}" at ${placeName} since Jan 1, ${y.year} (${plural(y.entries, 'reading')})`)
        }
        return { lines }
      }
      case 'cattle_moved': {
        const head = num('head')
        if (head == null) return { lines }
        // Block 25: the receipt names the bunch and says where it is NOW — read
        // back off the bunch itself, so it only claims a place the bunch has.
        const lotId = typeof payload.herd_lot_id === 'string' ? payload.herd_lot_id : null
        const { data: lotRow } = lotId ? await supabase.from('herd_lots').select('name, class, place_id').eq('id', lotId).maybeSingle() : { data: null }
        const lot = lotRow as { name: string | null; class: MovedBunch['class']; place_id: string | null } | null
        const there = !!lot && !!placeName && lot.place_id === payload.to_place_id
        lines.push(`${movedWho(head, lot)}${there ? ` — now at ${placeName}` : placeName ? ` moved to ${placeName}` : ' moved'}${unnamed(lot)}`)
        return { lines }
      }
      case 'bunch_seen': {
        // Block 30: the receipt names the bunch and where it was seen — read
        // back off the bunch, and it never says the bunch's place changed.
        const lotId = typeof payload.herd_lot_id === 'string' ? payload.herd_lot_id : null
        const { data: lotRow } = lotId ? await supabase.from('herd_lots').select('name, class').eq('id', lotId).maybeSingle() : { data: null }
        const lot = lotRow as { name: string | null; class: MovedBunch['class'] } | null
        lines.push(`${movedWho(null, lot)} seen${placeName ? ` at ${placeName}` : ''}`)
        return { lines }
      }
      case 'cattle_worked': {
        const head = num('head')
        const what = typeof payload.what === 'string' ? payload.what : ''
        if (head == null) return { lines }
        lines.push(`${head.toLocaleString()} head ${what || 'worked'}${at}`)
        return { lines }
      }
      // Block 14: the count against what the bunch held. The bunch's stored
      // number does NOT move here. Block 68: said in the notebook's words —
      // short or over — and, when it is not what the bunch held, the last few
      // counts of that bunch right under it, which is what a person checks
      // before deciding to count again.
      case 'cattle_counted': {
        const counted = num('counted'), expected = num('expected')
        if (counted == null) return { lines }
        // Block 22 (ruling 6) + Block 23 (ruling 3): a count that SET the bunch
        // says so in one line, in the same shape a split's receipt uses —
        // "220 → 198". A count that changed nothing reads as it always has.
        if (payload.set_head === true && expected != null && expected !== counted) {
          return { lines: [`${expected.toLocaleString()} → ${counted.toLocaleString()}`] }
        }
        const lotId = typeof payload.herd_lot_id === 'string' ? payload.herd_lot_id : ''
        const me = { id: self.id ?? '', lotId, ts: self.ts ?? new Date().toISOString(), kind: 'count' as const, counted, held: expected }
        // The trail is read only when it will be shown: a count that matches says one line.
        const all = lotId && comesUpDifferent(counted, expected) ? (await countsByLot(supabase, [lotId]))[lotId] ?? [] : []
        return { lines: countReceipt(all, me) }
      }
      // Block 68: the calf tally. Its own two lines, the earlier tally of the
      // year if there is one, and — only when cows were counted and are not
      // what the bunch holds — the count's own receipt after them.
      case 'calves_counted': {
        const heifers = num('heifer_calves'), steers = num('steer_calves')
        const lotId = typeof payload.herd_lot_id === 'string' ? payload.herd_lot_id : ''
        if (heifers == null || steers == null) return { lines }
        const me = { id: self.id ?? '', lotId, ts: self.ts ?? new Date().toISOString(), kind: 'tally' as const, counted: num('cows'), held: num('expected'), heifers, steers }
        const all = lotId ? (await countsByLot(supabase, [lotId]))[lotId] ?? [] : []
        return { lines: tallyReceipt(all, me) }
      }
    }
  } catch {
    // The row is saved; a failed read of the ledgers costs the answer, not the entry.
  }
  return { lines }
}
