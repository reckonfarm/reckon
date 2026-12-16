import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase'
import { effective } from '@/lib/ledger-effective'
import { isWaterState, type WaterState } from '@/lib/manual-log'

// ─── Water that is not OK (Block 60, ruling 2) ───────────────────────────────
// The newest water check that STANDS at each place — through the correction
// chain and never a deleted one — and, of those, the ones that are not OK.
// That is the whole rule: Low, Dry and Frozen stay until someone records OK at
// that place, and nothing else clears them. No age cut, no dismissal.
//
// Read on the caller's client, so membership is the scope (RLS): everyone on
// the ranch sees it, nobody off it does. Any source — a person today, a tank
// sensor later, writing the same type.
//
// A place in the trash is left out: nobody can record OK at a place they
// cannot pick, and the check comes back with the place if it is put back.

export interface WaterNotOk {
  eventId: string
  placeId: string
  placeName: string
  state: Exclude<WaterState, 'ok'>
  who: string
  ts: string
  note: string | null
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null)
interface Row { id: string; ts: string; created_at: string; user_id: string; payload: Record<string, unknown> | null }

export async function getWaterNotOk(supabase: SupabaseClient, userId: string): Promise<WaterNotOk[]> {
  try {
    const { data, error } = await effective(supabase.from('events').select('id, ts, created_at, user_id, payload').eq('type', 'water_check'))
      .order('ts', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(500)
    if (error) return []
    const newest = new Map<string, Row>()
    for (const r of (data ?? []) as Row[]) {
      const pid = str(r.payload?.place_id)
      if (pid && isWaterState(r.payload?.state) && !newest.has(pid)) newest.set(pid, r)
    }
    const bad = [...newest.entries()].filter(([, r]) => r.payload!.state !== 'ok')
    if (bad.length === 0) return []
    const others = [...new Set(bad.map(([, r]) => r.user_id).filter(id => id && id !== userId))]
    const [places, people] = await Promise.all([
      supabase.from('places').select('id, name').in('id', bad.map(([pid]) => pid)).is('deleted_at', null),
      others.length ? createServiceClient().from('profiles').select('id, display_name, email').in('id', others) : Promise.resolve({ data: [] as { id: string; display_name: string | null; email: string | null }[] }),
    ])
    const placeName = new Map(((places.data ?? []) as { id: string; name: string }[]).map(p => [p.id, p.name]))
    const person = new Map(((people.data ?? []) as { id: string; display_name: string | null; email: string | null }[]).map(p => [p.id, p.display_name?.trim() || p.email || 'Someone on the ranch']))
    return bad
      .filter(([pid]) => placeName.has(pid))
      .map(([pid, r]) => ({
        eventId: r.id, placeId: pid, placeName: placeName.get(pid)!, state: r.payload!.state as WaterNotOk['state'],
        who: r.user_id === userId ? 'You' : person.get(r.user_id) ?? 'Someone on the ranch', ts: r.ts, note: str(r.payload?.note),
      }))
      .sort((a, b) => b.ts.localeCompare(a.ts))
  } catch {
    return []
  }
}
