import 'server-only'
import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getHayLedger, type HayLedger } from '@/lib/hay/queries'
import { effective } from '@/lib/ledger-effective'
import { ranchDayStartIso, ranchDayEndIso } from '@/lib/activity'
import { dayKey, ranchYearStart, todayKey } from '@/lib/jobs/format'

// ─── Your place, in three numbers (Block 51, ruling 2) ───────────────────────
// What a signed-in person reads first: bales on hand, what was fed yesterday,
// the last rain reading. Each is the ranch's own record read through the
// caller's RLS-scoped client and the correction chain (`effective`), and each
// is null when there is nothing behind it — a ranch that has never counted hay
// has no on-hand number, a day with no feeding has no "fed yesterday", and
// neither is ever a zero.

export interface PlaceNumbers {
  /** Bales on hand, with the day of the count it rests on. Null with no count.
   *  Block 66: `about` when a day the usual filled is in the number; `stalledAsOf` the day it stopped moving, when a usual went unanswered. */
  onHand: { bales: number; countedOn: string; about: boolean; stalledAsOf: string | null } | null
  /** Bales fed on yesterday's ranch day, and how many entries said so. Null when none. */
  fedYesterday: { bales: number; entries: number } | null
  /** The newest rain reading anyone recorded. Null when none. */
  lastRain: { inches: number; ts: string; place: string | null } | null
  /** Block 53: true only when the ranch is KNOWN to have no record of any kind. A read that fails is false — never claim an empty ranch on a hiccup. */
  nothingYet: boolean
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

/**
 * Block 59: bales on hand, read ONCE per request for one client. Today's place
 * card and the repeat card under it both say this number; the second asker
 * gets the first one's answer, never a second ledger read.
 */
export const getOnHandOnce = cache(async (supabase: SupabaseClient): Promise<PlaceNumbers['onHand']> => {
  const ledger = await getLedgerOnce(supabase)
  const oh = ledger?.summary?.onHand ?? null
  return oh ? { bales: oh.bales, countedOn: oh.baseline.asOf, about: oh.about, stalledAsOf: oh.stalledAsOf } : null
})

/** Block 66: the hay ledger itself, read ONCE per request for one client — Today's place card, its feeding rows and the usual's ask all read this one. */
export const getLedgerOnce = cache(async (supabase: SupabaseClient): Promise<HayLedger | null> => {
  const nowMs = Date.now()
  return getHayLedger(supabase, { sinceWithoutBaseline: ranchYearStart(nowMs), now: nowMs }).catch(() => null)
})

export async function getPlaceNumbers(supabase: SupabaseClient, nowMs: number = Date.now()): Promise<PlaceNumbers> {
  const yesterday = dayKey(new Date(`${todayKey(nowMs)}T12:00:00Z`).getTime() - 86_400_000)
  const [onHand, fed, rain, nothingYet] = await Promise.all([
    getOnHandOnce(supabase),
    // Its own read, not the ledger's rows: the ledger is cut at the last count,
    // so a count made this morning would hide yesterday's feeding.
    (async () => {
      try {
        const { data, error } = await effective(supabase.from('events').select('payload')
          .eq('type', 'hay_fed').eq('payload->>source', 'manual'))
          .gte('ts', ranchDayStartIso(yesterday)).lt('ts', ranchDayEndIso(yesterday)).limit(200)
        if (error) return null
        const bales = ((data ?? []) as { payload: Record<string, unknown> | null }[]).map(r => num(r.payload?.bales)).filter((b): b is number => b != null && b > 0)
        return bales.length ? { bales: bales.reduce((s, b) => s + b, 0), entries: bales.length } : null
      } catch { return null }
    })(),
    (async () => {
      try {
        const { data, error } = await effective(supabase.from('events').select('ts, payload')
          .eq('type', 'rain').eq('payload->>source', 'manual'))
          .order('ts', { ascending: false }).limit(1)
        if (error) return null
        const row = ((data ?? []) as { ts: string; payload: Record<string, unknown> | null }[])[0]
        const inches = row ? num(row.payload?.inches) : null
        if (!row || inches == null || inches < 0) return null
        const placeId = str(row.payload?.place_id)
        let place: string | null = null
        if (placeId) {
          const { data: p } = await supabase.from('places').select('name').eq('id', placeId).maybeSingle()
          place = str((p as { name?: string } | null)?.name)
        }
        return { inches, ts: row.ts, place }
      } catch { return null }
    })(),
    (async () => {
      try {
        const { count, error } = await supabase.from('events').select('id', { count: 'exact', head: true }).limit(1)
        return !error && count === 0
      } catch { return false }
    })(),
  ])
  return {
    onHand,
    fedYesterday: fed,
    lastRain: rain,
    nothingYet,
  }
}
