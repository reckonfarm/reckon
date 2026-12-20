import type { OutboxItem } from '@/lib/outbox'
import { CALF_TALLY_TYPE, trailOf, type CountEntry } from '@/lib/cattle/counts'

// ─── Block 68: the count trail, kept on the phone ────────────────────────────
// "Last counts: 215 on Jun 3 · …" has to show at a gate with no signal. So the
// last answer the ranch gave (GET /api/ranch/counts) is kept here, and the
// counts this phone has made since — still waiting, or sent after that answer —
// are read straight off the outbox and laid over it. Nothing new is stored on
// the ranch; this is a copy for reading, and a phone too full to keep it loses
// only the line, never a record (the write is allowed to fail).
//
// In PRIVATE_KEYS (lib/private-state): one person's counts are not the next
// person's on a shared phone.
export const COUNTS_KEY = 'dryline_counts_v1'
type KeptCount = { id: string; ts: string; counted: number }
export interface KeptCounts { at: number; counts: Record<string, KeptCount[]> }

export function readKeptCounts(): KeptCounts | null {
  try {
    const raw = localStorage.getItem(COUNTS_KEY)
    const v = raw ? JSON.parse(raw) as KeptCounts : null
    return v && typeof v.at === 'number' && v.counts && typeof v.counts === 'object' ? v : null
  } catch { return null }
}

/** Ask the ranch, keep the answer. Null when there is no signal — the caller keeps what it had. */
export async function refreshKeptCounts(): Promise<KeptCounts | null> {
  try {
    const at = Date.now()
    const r = await fetch('/api/ranch/counts')
    if (!r.ok) return null
    const j = await r.json() as { counts?: Record<string, KeptCount[]> }
    if (!j.counts || typeof j.counts !== 'object') return null
    const kept = { at, counts: j.counts }
    try { localStorage.setItem(COUNTS_KEY, JSON.stringify(kept)) } catch { /* full, or private mode: the line is a courtesy */ }
    return kept
  } catch { return null }
}

/** A count this phone made, read off its outbox item — or null when the item is not one. */
function fromOutbox(item: OutboxItem): CountEntry | null {
  const b = item.body
  const lotId = typeof b.herd_lot_id === 'string' ? b.herd_lot_id : null
  const counted = b.type === 'cattle_counted' ? b.counted : b.type === CALF_TALLY_TYPE ? b.cows : null
  if (!lotId || typeof counted !== 'number' || !Number.isFinite(counted)) return null
  const ts = typeof b.ts === 'string' ? b.ts : new Date(item.createdAt).toISOString()
  return { id: item.id, lotId, ts, kind: b.type === CALF_TALLY_TYPE ? 'tally' : 'count', counted, held: null }
}

/**
 * The last three counts of one bunch, newest first, from what this phone holds.
 * An outbox item counts when the ranch has not answered since it was sent — a
 * refused one never does (it is not on the record), and one sent before the
 * kept answer is already in that answer, or was deleted and should not return.
 */
export function keptTrail(lotId: string, kept: KeptCounts | null, outbox: OutboxItem[]): CountEntry[] {
  const fromRanch: CountEntry[] = (kept?.counts[lotId] ?? []).map(c => ({ id: c.id, lotId, ts: c.ts, kind: 'count' as const, counted: c.counted, held: null }))
  const have = new Set(fromRanch.map(e => e.id))
  const mine = outbox
    .filter(i => i.state !== 'failed' && !have.has(i.id) && !(i.serverId && have.has(i.serverId)))
    .filter(i => !(i.state === 'synced' && kept && i.syncedAt != null && i.syncedAt < kept.at))
    .map(fromOutbox)
    .filter((e): e is CountEntry => e !== null)
  return trailOf([...fromRanch, ...mine], lotId)
}
