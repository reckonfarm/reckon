import type { SupabaseClient } from '@supabase/supabase-js'
import { getRanchLots } from '@/lib/herd-lots'
import { lotLabel } from '@/lib/herd'
import { calvingFloor, standingMoves } from '@/lib/cattle/join-reads'
import { CALVING_ROW_DAYS } from '@/lib/cattle/join'
import CalvingRows from './CalvingRows'

// ─── Today, at calving (Block 72) ─────────────────────────────────────────────
// One row per bunch that has had a standing pair-out in the last fourteen days:
// what is left in it, and the one button. After fourteen days with none the row
// is gone — no "late", nothing asked. Read on the caller's own client, inside
// its own streamed box; it holds nothing above it.
export default async function CalvingToday({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const asOf = new Date().toISOString()   // before the bunches are read: a move the ranch takes after this is laid over them
  const [moves, lots] = await Promise.all([
    standingMoves(supabase, calvingFloor()).catch(() => []),
    getRanchLots(supabase, userId).catch(() => []),
  ])
  const floor = new Date(Date.parse(asOf) - CALVING_ROW_DAYS * 86_400_000).toISOString()
  const recent = new Set(moves.filter(m => m.kind === 'pair_out' && m.ts >= floor).map(m => m.fromId))
  const rows = lots.filter(l => recent.has(l.id)).map(l => ({ lotId: l.id, name: lotLabel(l), left: l.head_count }))
  if (rows.length === 0) return null
  return <CalvingRows rows={rows} asOf={asOf} />
}
