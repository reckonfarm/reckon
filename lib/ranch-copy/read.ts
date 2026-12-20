import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ACTIVITY_TYPES, describeEvent, type ActivityRow, type Names } from '@/lib/activity'
import { LOT_CLASS_LABELS, type LotClass } from '@/lib/herd'
import { removedName, type MovedBunch } from '@/lib/move-line'
import type { CopyEvent, CopyInput, CopyLot, CopyMember, CopyPlace } from './build'

// ─── Reading one ranch for its copy (Block 71) ────────────────────────────────
// READS ONLY. Every query below names the one ranch id it was handed, and the
// ranch's own tables are read on the OWNER'S OWN client, so the membership
// policy (043) is a second gate behind the filter: a wrong id here would come
// back empty, never as another ranch's rows.
//
// The service role reads two things the owner's client cannot: who else is on
// the ranch (a member sees only their own ranch_members row) and people's names
// (profiles is not ranch-scoped). It asks for the NAME COLUMN ONLY — never the
// email, never the phone — and only for people on this ranch or in its record.
//
// What is an entry: a row a person made. A machine's rows carry a device and
// are left out, and so is an alert, which is Dryline's and not the ranch's.
// Deleted rows are read on purpose (the copy marks them); nothing here filters
// on deleted, corrected or removed.

const EVENT_COLS = 'id, type, ts, created_at, ingested_at, user_id, device_id, payload, supersedes_event_id, superseded_by, voided_at, correction_reason, deleted_at, deleted_by'
const PAGE = 1000

export class CopyReadError extends Error {}

export async function readRanchForCopy(owner: SupabaseClient, service: SupabaseClient, ranchId: string, madeAt: Date): Promise<CopyInput> {
  const fail = (what: string, message?: string): never => { throw new CopyReadError(`${what}${message ? `: ${message}` : ''}`) }

  const { data: ranch, error: ranchErr } = await owner.from('ranches').select('name').eq('id', ranchId).maybeSingle()
  if (ranchErr || !ranch) fail('ranch', ranchErr?.message)

  const events: (CopyEvent & { ingested_at: string; device_id: string | null })[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await owner.from('events').select(EVENT_COLS)
      .eq('ranch_id', ranchId).is('device_id', null).neq('type', 'alert')
      .order('ts', { ascending: true }).order('id', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) fail('entries', error.message)
    const page = (data ?? []) as unknown as typeof events
    events.push(...page)
    if (page.length < PAGE) break
  }

  const [lotsR, placesR, membersR] = await Promise.all([
    owner.from('herd_lots').select('id, name, class, head_count, avg_weight, weight_unit, purpose, place_id, created_at, updated_at, retired_at, deleted_at').eq('ranch_id', ranchId),
    owner.from('places').select('id, name, kind, acres, parent_id, geometry, created_at, updated_at, retired_at, deleted_at').eq('ranch_id', ranchId),
    service.from('ranch_members').select('user_id, role, created_at').eq('ranch_id', ranchId),
  ])
  if (lotsR.error) fail('bunches', lotsR.error.message)
  if (placesR.error) fail('places', placesR.error.message)
  if (membersR.error) fail('people', membersR.error.message)
  const lots = (lotsR.data ?? []) as CopyLot[]
  const places = (placesR.data ?? []) as CopyPlace[]
  const members = (membersR.data ?? []) as CopyMember[]

  const ids = new Set<string>()
  for (const m of members) ids.add(m.user_id)
  for (const e of events) { if (e.user_id) ids.add(e.user_id); if (e.deleted_by) ids.add(e.deleted_by) }
  const personNames: Record<string, string | null> = {}
  if (ids.size) {
    const { data, error } = await service.from('profiles').select('id, display_name').in('id', [...ids])
    if (error) fail('names', error.message)
    for (const p of (data ?? []) as { id: string; display_name: string | null }[]) personNames[p.id] = p.display_name
  }

  // The app's own one line for an entry, from the same function the record
  // page uses, so the copy and the screen say the same thing.
  const placeById = new Map(places.map(p => [p.id, p]))
  const lotById = new Map(lots.map(l => [l.id, l]))
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null)
  const label = (l: CopyLot) => l.name?.trim() || LOT_CLASS_LABELS[l.class as LotClass] || l.class
  const names: Names = {
    place: id => { const p = placeById.get(s(id) ?? ''); return p ? removedName(p.name, !!p.deleted_at) : null },
    lot: id => { const l = lotById.get(s(id) ?? ''); return l ? removedName(label(l), !!l.deleted_at) : null },
    bunch: id => { const l = lotById.get(s(id) ?? ''); return l ? ({ name: l.name, class: l.class as MovedBunch['class'], deleted: !!l.deleted_at }) : null },
    person: () => '',
  }
  const listed = new Set<string>(ACTIVITY_TYPES)
  const byId = new Map(events.map(e => [e.id, e]))
  const describe = (e: CopyEvent): string | null => {
    const row = byId.get(e.id)
    if (!row || !listed.has(e.type)) return null
    try { return describeEvent({ ...row, user_id: row.user_id ?? '', created_at: row.created_at ?? row.ts, payload: row.payload ?? {} } as ActivityRow, names) } catch { return null }
  }

  return { ranchName: ((ranch as { name?: string } | null)?.name ?? '').trim() || 'Ranch', madeAt, events, lots, places, members, personNames, describe }
}
