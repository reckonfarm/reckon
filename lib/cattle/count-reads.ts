import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { effective } from '@/lib/ledger-effective'
import { createServiceClient } from '@/lib/supabase'
import { CALF_TALLY_TYPE, entryOf, type CountEntry } from './counts'

// ─── Block 68: the counts and calf tallies that STAND, by bunch ───────────────
// One read on the caller's own client — the membership policy on events is the
// gate, so another ranch's counts are never in the answer. Standing only
// (lib/ledger-effective): a corrected count is read through its correction and
// a removed or deleted one is not read at all. A head count that was only SET
// is a different kind of entry and is never asked for here.
//
// Newest first. `names` adds who and where for the bunch's own list; the trail
// on the sheet and the receipt need neither and skip the two extra reads.
const KINDS = ['cattle_counted', CALF_TALLY_TYPE]
const ROWS = 600

export async function countsByLot(supabase: SupabaseClient, lotIds: string[], opts: { names?: boolean } = {}): Promise<Record<string, CountEntry[]>> {
  if (lotIds.length === 0) return {}
  const { data } = await effective(supabase.from('events').select('id, type, ts, user_id, payload').in('type', KINDS))
    .in('payload->>herd_lot_id', lotIds).order('ts', { ascending: false }).order('id', { ascending: false }).limit(ROWS)
  const rows = (data ?? []) as { id: string; type: string; ts: string; user_id: string; payload: Record<string, unknown> | null }[]

  const who = new Map<string, string>(), where = new Map<string, string>()
  if (opts.names && rows.length) {
    const userIds = [...new Set(rows.map(r => r.user_id))]
    const placeIds = [...new Set(rows.map(r => r.payload?.place_id).filter((v): v is string => typeof v === 'string' && !!v))]
    const [profiles, places] = await Promise.all([
      createServiceClient().from('profiles').select('id, display_name').in('id', userIds),
      placeIds.length ? supabase.from('places').select('id, name').in('id', placeIds) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    ])
    for (const p of (profiles.data ?? []) as { id: string; display_name: string | null }[]) { const name = p.display_name?.trim(); if (name) who.set(p.id, name) }
    for (const p of (places.data ?? []) as { id: string; name: string }[]) where.set(p.id, p.name)
  }

  const out: Record<string, CountEntry[]> = {}
  for (const r of rows) {
    const e = entryOf(r)
    if (!e) continue
    const placeId = typeof r.payload?.place_id === 'string' ? r.payload.place_id : null
    ;(out[e.lotId] ??= []).push(opts.names ? { ...e, who: who.get(r.user_id) ?? null, place: placeId ? where.get(placeId) ?? null : null } : e)
  }
  return out
}
