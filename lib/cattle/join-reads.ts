import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { effective } from '@/lib/ledger-effective'
import { ranchYearStart } from '@/lib/jobs/format'
import { createServiceClient } from '@/lib/supabase'
import { CALVING_ROW_DAYS, joinReceipt, keptKind, moveOf, pairedOut, type BunchOf, type Move } from './join'

// ─── Block 72: the standing moves between bunches, read for the screens ───────
// One read on the caller's own client — the membership policy on events is the
// gate, so another ranch's moves are never in the answer. Standing only
// (lib/ledger-effective): a deleted pair-out is not read, so "paired out since"
// drops by it the moment it goes to the trash and comes back with an Undo.
//
// What kind a move is stands on the record (Block 75); an older one is read from
// what the two bunches are (lib/cattle/join), so the bunches are read beside it — the trashed ones too, so a move into a bunch
// since deleted still reads as what it was.
const ROWS = 800

type Row = { id: string; ts: string; type: string; payload: Record<string, unknown> | null }
type LotRow = { id: string; name: string | null; class: string }

async function bunchesOf(supabase: SupabaseClient, ids: string[]): Promise<BunchOf> {
  if (ids.length === 0) return () => null
  const { data } = await supabase.from('herd_lots').select('id, name, class').in('id', ids)
  const by = new Map(((data ?? []) as LotRow[]).map(l => [l.id, l]))
  return id => by.get(id) ?? null
}
const idsIn = (rows: Row[]): string[] => {
  const ids = new Set<string>()
  for (const r of rows) {
    const p = r.payload ?? {}
    if (typeof p.source_lot_id === 'string') ids.add(p.source_lot_id)
    for (const g of (Array.isArray(p.results) ? p.results : []) as { lot_id?: unknown }[]) if (typeof g.lot_id === 'string') ids.add(g.lot_id)
  }
  return [...ids]
}

/** Every standing move between bunches since `sinceIso`, oldest first. `fromLot` narrows it to one source. */
export async function standingMoves(supabase: SupabaseClient, sinceIso: string, fromLot?: string): Promise<Move[]> {
  let q = effective(supabase.from('events').select('id, ts, type, payload').eq('type', 'group_action').eq('payload->>action', 'split')).gte('ts', sinceIso)
  if (fromLot) q = q.eq('payload->>source_lot_id', fromLot)
  const { data } = await q.order('ts', { ascending: true }).limit(ROWS)
  const rows = (data ?? []) as Row[]
  const bunchOf = await bunchesOf(supabase, idsIn(rows))
  return rows.map(r => moveOf(r, bunchOf)).filter((m): m is Move => m !== null)
}

/** The floor that holds both this calendar year and the last fourteen days (a January that looks back into December). */
export function calvingFloor(nowMs: number = Date.now()): string {
  const year = ranchYearStart(nowMs), days = new Date(nowMs - CALVING_ROW_DAYS * 86_400_000).toISOString()
  return year < days ? year : days
}

/**
 * The day of a bunch's latest standing head count, when that count is at or after
 * `ts` — then a move of `ts` changed no head there. Null when the move counted.
 * The same row 066's rebuild_lot_head anchors on: latest by ts, then by arrival.
 */
async function countedSince(supabase: SupabaseClient, lotId: string, ts: string): Promise<string | null> {
  const { data } = await effective(supabase.from('events').select('ts').eq('type', 'head_count_set').eq('payload->>lot_id', lotId))
    .order('ts', { ascending: false }).order('ingested_at', { ascending: false }).limit(1)
  const at = ((data ?? []) as { ts: string }[])[0]?.ts
  return at && Date.parse(at) >= Date.parse(ts) ? at : null
}

/**
 * Block 75 — WHAT KIND IT WAS, WRITTEN ON THE RECORD. record_group_action takes no
 * word of its own for it and events has no client update policy, so the route
 * writes it with the service client straight after, on the one row this same
 * caller just made (its id, its author, its type). It adds one key and changes no
 * other; a working that is not a move between bunches gets nothing. If the write
 * fails the record still reads from the two classes, as every older one does.
 */
export async function keepJoinKind(supabase: SupabaseClient, row: Row, userId: string): Promise<void> {
  try {
    if (keptKind(row.payload)) return
    const move = moveOf(row, await bunchesOf(supabase, idsIn([row])))
    if (!move) return
    await createServiceClient().from('events').update({ payload: { ...row.payload, join_kind: move.kind } })
      .eq('id', row.id).eq('user_id', userId).eq('type', 'group_action')
  } catch { /* the record is saved; its kind is read from the classes */ }
}

/**
 * The receipt for a working that just landed, when it is a move between two
 * bunches — or null, and the caller says what it always said. Built from what
 * the database wrote on the record, and the tally from the record as it now
 * stands (this move included).
 */
export async function joinConsequence(supabase: SupabaseClient, row: Row): Promise<{ lines: string[] } | null> {
  try {
    const me = moveOf(row, await bunchesOf(supabase, idsIn([row])))
    if (!me) return null
    const [from, to] = await Promise.all([countedSince(supabase, me.fromId, row.ts), countedSince(supabase, me.toId, row.ts)])
    if (me.kind !== 'pair_out') return { lines: joinReceipt(me, null, Date.now(), { from, to }) }
    const at = new Date(row.ts).getTime()
    const year = await standingMoves(supabase, ranchYearStart(at), me.fromId)
    const all = year.some(m => m.id === me.id) ? year : [...year, me]
    return { lines: joinReceipt(me, pairedOut(all, me.fromId, at), Date.now(), { from, to }) }
  } catch {
    return null   // the move is saved; a failed read costs the answer, not the record
  }
}
