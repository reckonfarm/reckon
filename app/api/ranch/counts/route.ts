import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { sessionUser } from '@/lib/auth-user'
import { getRanchLots } from '@/lib/herd-lots'
import { countsByLot } from '@/lib/cattle/count-reads'

// ─── Block 68: the last few counts of each bunch, for the phone to keep ──────
// The count sheet shows "Last counts: …" under the number, and it has to show
// it at a gate with no signal — so the phone asks here whenever it can and
// keeps the answer (lib/count-trail-kept). Reads only, on the caller's own
// client: the ranch is the one his membership names, and nothing is written.
//
// Five a bunch is two more than the trail shows, so a count deleted since the
// last answer still leaves three. Each one is an id, a moment and a number.
export const dynamic = 'force-dynamic'
const KEEP = 5

export async function GET(req: NextRequest) {
  const s = await sessionUser(req)
  if (!s) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const lots = await getRanchLots(s.supabase, s.user.id).catch(() => [])
  const all = await countsByLot(s.supabase, lots.map(l => l.id)).catch(() => null)
  if (!all) return NextResponse.json({ error: 'The counts could not be read just now.' }, { status: 503 })
  const counts: Record<string, { id: string; ts: string; counted: number }[]> = {}
  for (const [lotId, entries] of Object.entries(all)) {
    const kept = entries.filter(e => e.counted != null).slice(0, KEEP).map(e => ({ id: e.id, ts: e.ts, counted: e.counted as number }))
    if (kept.length) counts[lotId] = kept
  }
  return NextResponse.json({ counts })
}
