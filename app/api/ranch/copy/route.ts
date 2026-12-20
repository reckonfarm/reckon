import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { getCache } from '@vercel/functions'
import { zipSync, strToU8, type Zippable } from 'fflate'
import { createServiceClient } from '@/lib/supabase'
import { sessionUser } from '@/lib/auth-user'
import { resolveRanchId } from '@/lib/ranch-membership'
import { membershipRole } from '@/lib/invitations'
import { buildCopy } from '@/lib/ranch-copy/build'
import { readRanchForCopy } from '@/lib/ranch-copy/read'
import { COPY_OWNER_ONLY, COPY_JUST_MADE, COPY_FAILED, COPY_WAIT_SECONDS } from '@/lib/ranch-copy/words'

// ─── GET /api/ranch/copy — a copy of your records (Block 71) ──────────────────
// One zip, made on request and sent straight back. Nothing is kept on the
// server, nothing is emailed, and nothing is written to any ranch table: this
// route READS.
//
// WHO: the ranch OWNER only. The person is the session's; the ranch is that
// person's own membership; the role is read on the server. Nothing in the
// request is ever read to choose a ranch — no query, no body, no header — so
// there is no id a caller could swap. A hand is refused in the ranch's own
// words; signed out is refused.
//
// ONE A MINUTE PER RANCH. The hold is a single key in the runtime cache with a
// sixty-second life, set before the copy is made and dropped if making it
// fails. It is not a ranch table and it is not the record.
export const dynamic = 'force-dynamic'

const holds = () => getCache({ namespace: 'ranch-copy-v1' })
const local = new Map<string, number>()   // the fallback when no shared cache answers (a local build)

async function heldUntil(ranchId: string): Promise<number> {
  try { const got = await holds().get(ranchId); if (typeof got === 'number') return got } catch { /* fall through */ }
  return local.get(ranchId) ?? 0
}
async function hold(ranchId: string, until: number): Promise<void> {
  local.set(ranchId, until)
  try { await holds().set(ranchId, until, { ttl: COPY_WAIT_SECONDS, name: 'ranch copy hold' }) } catch { /* the local hold stands */ }
}
async function letGo(ranchId: string): Promise<void> {
  local.delete(ranchId)
  try { await holds().delete(ranchId) } catch { /* it ends by itself in a minute */ }
}

export async function GET(req: NextRequest) {
  const s = await sessionUser(req)
  if (!s) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
  const ranchId = await resolveRanchId(s.supabase, s.user.id)
  if (!ranchId) return NextResponse.json({ error: 'You are not on a ranch yet.' }, { status: 404 })
  if ((await membershipRole(s.supabase, s.user.id, ranchId)) !== 'owner') return NextResponse.json({ error: COPY_OWNER_ONLY }, { status: 403 })

  const now = Date.now()
  if ((await heldUntil(ranchId)) > now) return NextResponse.json({ error: COPY_JUST_MADE }, { status: 429, headers: { 'Retry-After': String(COPY_WAIT_SECONDS) } })
  await hold(ranchId, now + COPY_WAIT_SECONDS * 1000)

  try {
    const madeAt = new Date(now)
    const copy = buildCopy(await readRanchForCopy(s.supabase, createServiceClient(), ranchId, madeAt))
    const entries: Zippable = {}
    for (const f of copy.files) entries[f.name] = [strToU8(f.text), { mtime: madeAt }]
    const bytes = zipSync(entries, { level: 6 })
    return new Response(new Blob([bytes as BlobPart]).stream(), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${copy.fileName}"`,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'no-store, private',
        'X-Copy-Made-Ms': String(Date.now() - now),
      },
    })
  } catch (e) {
    await letGo(ranchId)
    console.error('ranch copy failed', e instanceof Error ? e.message : e)
    return NextResponse.json({ error: COPY_FAILED }, { status: 500 })
  }
}
