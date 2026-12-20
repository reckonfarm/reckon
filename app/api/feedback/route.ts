import type { NextRequest } from 'next/server'
import { sessionUser } from '@/lib/auth-user'
import { createServiceClient } from '@/lib/supabase'
import { sendSomethingWrong } from '@/lib/email'

const SENTIMENTS = ['positive', 'neutral', 'negative'] as const
type Sentiment = (typeof SENTIMENTS)[number]

const MESSAGE_MAX = 2000

// Optional auth: capture who it is if a session exists, but never reject anon.
// The ranch and the person's role on it come from their OWN membership row,
// read under RLS on their own client — the phone is never asked which ranch.
interface Sender { id: string; email: string | null; ranchId: string | null; ranchName: string | null; role: string | null }
async function getOptionalSender(request: Request): Promise<Sender | null> {
  try {
    const s = await sessionUser(request)
    if (!s) return null
    const who: Sender = { id: s.user.id, email: s.user.email ?? null, ranchId: null, ranchName: null, role: null }
    const { data } = await s.supabase
      .from('ranch_members')
      .select('ranch_id, role, ranches(name)')
      .eq('user_id', s.user.id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle()
    if (data) {
      const rel = data.ranches as { name?: unknown } | { name?: unknown }[] | null
      const raw = Array.isArray(rel) ? rel[0]?.name : rel?.name
      who.ranchName = typeof raw === 'string' && raw.trim() ? raw.trim() : null
      who.role = typeof data.role === 'string' ? data.role : null
      who.ranchId = typeof data.ranch_id === 'string' ? data.ranch_id : null
    }
    return who
  } catch {
    return null
  }
}

// POST /api/feedback — accepts feedback from anyone (logged in or not).
// Requires at least one of { sentiment, message }.
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return Response.json({ error: 'Invalid body' }, { status: 400 })
  }

  const rawSentiment = typeof body.sentiment === 'string' ? body.sentiment : null
  const sentiment: Sentiment | null =
    rawSentiment && (SENTIMENTS as readonly string[]).includes(rawSentiment)
      ? (rawSentiment as Sentiment)
      : null

  const message =
    typeof body.message === 'string' ? body.message.trim().slice(0, MESSAGE_MAX) : ''

  if (!sentiment && !message) {
    return Response.json(
      { error: 'Pick a sentiment or leave a note.' },
      { status: 400 },
    )
  }

  const page_path = typeof body.page_path === 'string' ? body.page_path.slice(0, 512) : null
  const url = typeof body.url === 'string' ? body.url.slice(0, 2048) : null
  // user_agent is captured server-side, never trusted from the client body.
  const user_agent = request.headers.get('user-agent')?.slice(0, 1024) ?? null

  // Session 1 (1): what they were looking at — the painted text of the screen —
  // rides along to PK's inbox. It is not kept in the table (the table keeps
  // the words and where); the email is the delivery.
  const screen_text = typeof body.screen_text === 'string' ? body.screen_text.slice(0, 4000) : ''
  const screen_width = typeof body.screen_width === 'number' ? body.screen_width : null
  const standalone = body.standalone === true
  const user = await getOptionalSender(request)
  const user_id = user?.id ?? null

  // Block 56B: the row carries the ranch when the sender is on one (076 adds
  // the column). On a database that has no such column yet the words are still
  // kept: the save is made again without it.
  const db = createServiceClient()
  const row = { user_id, sentiment, message: message || null, page_path, url, user_agent }
  let { error } = user?.ranchId
    ? await db.from('feedback').insert({ ...row, ranch_id: user.ranchId })
    : await db.from('feedback').insert(row)
  if (error && user?.ranchId) ({ error } = await db.from('feedback').insert(row))

  if (error) {
    return Response.json({ error: 'Could not save feedback' }, { status: 500 })
  }

  // The same minute, by email — the words first, then the screen. The row is
  // already kept, so a mail that fails is logged and reported, and never fails
  // the send. `mail` says what became of it: 'sent' carries the provider's own
  // id and the subject it was given; 'off' is an environment with mail switched
  // off; 'failed' is a provider that refused; 'none' is a tap with no words.
  let mail: { state: 'sent' | 'off' | 'failed' | 'none'; id?: string; subject?: string } = { state: 'none' }
  if (message) {
    try {
      const r = await sendSomethingWrong({ from: user?.email ?? null, ranchName: user?.ranchName ?? null, role: user?.role ?? null, words: message, pagePath: page_path, url, screenText: screen_text, userAgent: user_agent, screenWidth: screen_width, standalone })
      mail = r ? { state: 'sent', id: r.id, subject: r.subject } : { state: 'off' }
    } catch (e) {
      console.error('[feedback] email failed:', e instanceof Error ? e.message : e)
      mail = { state: 'failed' }
    }
  }

  return Response.json({ ok: true, mail })
}
