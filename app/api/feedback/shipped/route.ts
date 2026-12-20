import type { NextRequest } from 'next/server'
import { sessionUser } from '@/lib/auth-user'
import { createServiceClient } from '@/lib/supabase'
import { SHIPPED_NOT_HERE, shippedFloor, shippedShows, wroteCut, type ShippedItem } from '@/lib/shipped'

// Block 56C — "You asked for this. It's in."
//
// GET  /api/feedback/shipped          the signed-in person's OWN shipped messages he has not closed,
//                                     oldest first: { ok: true, items: [{ id, note, wrote }] }
// POST /api/feedback/shipped { id }   "Got it": marks one of HIS OWN messages seen
//
// The person comes from the session, never the body or the address. The table
// has no policy for any client role and none is added: the service role reads
// and writes here, after the session is proven, and every statement is pinned
// to that person's user_id. sessionUser, so the isolation suite can reach it.
//
//   200 { ok: true, … }
//   400 { ok: false }                         not an id
//   401 { ok: false }                         no session — the phone keeps the mark
//   404 { ok: false, error: SHIPPED_NOT_HERE } not his, not shipped, or no such message: one
//                                             answer for all three, so nothing is learned by guessing
//   503 { ok: false }                         the database did not answer — the phone keeps the mark
//
// The write touches shipped_seen_at and nothing else.

const MAX_ITEMS = 5

export async function GET(req: NextRequest) {
  try {
    const session = await sessionUser(req)
    if (!session) return Response.json({ ok: false, reason: 'not_signed_in' }, { status: 401 })
    const { data, error } = await createServiceClient()
      .from('feedback')
      .select('id, message, shipped_note, shipped_at')
      .eq('user_id', session.user.id)
      .not('shipped_at', 'is', null)
      .is('shipped_seen_at', null)
      .gte('shipped_at', shippedFloor())
      .order('shipped_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(MAX_ITEMS)
    if (error) return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
    const items: ShippedItem[] = ((data ?? []) as { id: number; message: string | null; shipped_note: string | null; shipped_at: string | null }[])
      .filter(r => shippedShows(r.shipped_at) && typeof r.shipped_note === 'string' && r.shipped_note.trim() !== '')
      .map(r => ({ id: Number(r.id), note: String(r.shipped_note).trim(), wrote: wroteCut(r.message) }))
    return Response.json({ ok: true, items }, { headers: { 'cache-control': 'no-store' } })
  } catch {
    return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await sessionUser(req)
    if (!session) return Response.json({ ok: false, reason: 'not_signed_in' }, { status: 401 })
    const body = await req.json().catch(() => null) as { id?: unknown } | null
    const id = body && (typeof body.id === 'number' || typeof body.id === 'string') && /^\d{1,15}$/.test(String(body.id)) ? Number(body.id) : null
    if (id == null || id < 1) return Response.json({ ok: false, reason: 'bad_id' }, { status: 400 })

    const db = createServiceClient()
    const notHere = () => Response.json({ ok: false, error: SHIPPED_NOT_HERE }, { status: 404 })
    const { data: row, error } = await db.from('feedback').select('id, shipped_seen_at')
      .eq('id', id).eq('user_id', session.user.id).not('shipped_at', 'is', null).maybeSingle()
    if (error) return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
    if (!row) return notHere()
    if (row.shipped_seen_at) return Response.json({ ok: true })   // a second phone, or a mark sent twice

    const { data: done, error: wErr } = await db.from('feedback').update({ shipped_seen_at: new Date().toISOString() })
      .eq('id', id).eq('user_id', session.user.id).not('shipped_at', 'is', null).is('shipped_seen_at', null).select('id')
    if (wErr) return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
    // Nothing changed between the read and the write only if PK took the mark back, or another phone got there first.
    if (!done || done.length === 0) {
      const { data: again } = await db.from('feedback').select('shipped_seen_at').eq('id', id).eq('user_id', session.user.id).not('shipped_at', 'is', null).maybeSingle()
      return again?.shipped_seen_at ? Response.json({ ok: true }) : notHere()
    }
    return Response.json({ ok: true })
  } catch {
    return Response.json({ ok: false, reason: 'not_ready' }, { status: 503 })
  }
}
