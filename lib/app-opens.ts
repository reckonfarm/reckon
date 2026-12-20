import { todayKey } from '@/lib/jobs/format'
import { isStandalone } from '@/lib/phone'

// ─── "This person opened the app today" (Block 55) ───────────────────────────
// One send per ranch day, plus one more if a later open that day is from the
// home-screen icon and the first was not. The phone remembers what it sent, so
// a second open the same day costs no request at all.
//
// With no signal the day waits here — the day and the ranch, nothing else —
// and goes the next time anything is sent. At most 40 days wait; the database
// takes none older (migration 076 owns that rule, the phone only stops keeping
// what would be refused).
//
// Nothing here is ever shown, nothing waits on it, and every failure is
// silent. Not the outbox: an open is not a record a person made.

/** In lib/private-state's PRIVATE_KEYS: one person's, cleared at sign-out. */
export const APP_OPENS_KEY = 'dryline_app_opens_v1'
const KEEP_DAYS = 40
const DAY_MS = 86_400_000

interface Waiting { r: string | null; d: string }
interface Kept {
  /** The ranch this phone last heard it writes for; null until the first answer. */
  ranch: string | null
  /** By ranch: the last day sent, and whether that send said "home-screen icon". */
  sent: Record<string, { d: string; i: boolean }>
  waiting: Waiting[]
}

const EMPTY: Kept = { ranch: null, sent: {}, waiting: [] }
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

function read(): Kept {
  try {
    const raw = JSON.parse(localStorage.getItem(APP_OPENS_KEY) ?? 'null') as Partial<Kept> | null
    if (!raw || typeof raw !== 'object') return { ...EMPTY, sent: {}, waiting: [] }
    const sent: Kept['sent'] = {}
    for (const [k, v] of Object.entries(raw.sent ?? {})) if (v && isDay(v.d)) sent[k] = { d: v.d, i: v.i === true }
    const waiting = (Array.isArray(raw.waiting) ? raw.waiting : [])
      .filter((w): w is Waiting => !!w && isDay(w.d) && (w.r === null || typeof w.r === 'string'))
    return { ranch: typeof raw.ranch === 'string' ? raw.ranch : null, sent, waiting }
  } catch { return { ...EMPTY, sent: {}, waiting: [] } }
}
function write(k: Kept): void {
  try { localStorage.setItem(APP_OPENS_KEY, JSON.stringify(k)) } catch { /* private mode, or full: the day is simply not remembered */ }
}

const floor = (today: string) => new Date(Date.parse(`${today}T12:00:00Z`) - KEEP_DAYS * DAY_MS).toISOString().slice(0, 10)

/** Pure: what the phone should hold after an open on `today`. Exported for the harness. */
export function noteOpen(k: Kept, today: string, installed: boolean): Kept {
  const last = k.ranch ? k.sent[k.ranch] : undefined
  const owed = !last || last.d !== today || (installed && !last.i)
  let waiting = k.waiting.filter(w => w.d >= floor(today))
  if (owed && !waiting.some(w => w.d === today && (w.r === k.ranch || w.r === null))) waiting = [...waiting, { r: k.ranch, d: today }]
  if (waiting.length > KEEP_DAYS) waiting = waiting.slice(waiting.length - KEEP_DAYS)
  return { ...k, waiting }
}

let busy = false
let noRanch = false   // signed in and on no ranch: asked once per page load, not on every wake

/**
 * Call when the signed-in app comes to the front. Returns at once; the send
 * happens behind it and tells nobody how it went.
 */
export function appOpened(): void {
  if (busy || noRanch || typeof window === 'undefined') return
  busy = true
  void (async () => {
    try {
      const today = todayKey()
      const installed = isStandalone()
      let k = noteOpen(read(), today, installed)
      write(k)
      for (const w of [...k.waiting]) {
        const here = w.d === today
        let res: Response
        try {
          res = await fetch('/api/opened', {
            method: 'POST', credentials: 'same-origin', keepalive: true,
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ day: w.d, ...(w.r ? { ranch_id: w.r } : {}), installed: here && installed }),
          })
        } catch { break }                                   // no signal: every day still waits
        const json = await res.json().catch(() => null) as { ok?: boolean; reason?: string; ranch_id?: string } | null
        if (res.status === 401 || res.status >= 500) break  // signed out, or not ready: keep the days
        if (res.status === 422 && json?.reason === 'future_day') continue   // a phone clock ahead of the ranch's: it waits for its day
        k = read()
        k.waiting = k.waiting.filter(x => !(x.d === w.d && x.r === w.r))
        if (res.ok && json?.ok && typeof json.ranch_id === 'string') {
          k.ranch = json.ranch_id
          if (here) k.sent[json.ranch_id] = { d: today, i: installed || (k.sent[json.ranch_id]?.d === today && k.sent[json.ranch_id].i) }
        } else if (res.ok && json?.reason === 'no_ranch') {
          noRanch = true
        }
        write(k)
        if (noRanch) break
      }
    } catch { /* silent */ } finally { busy = false }
  })()
}
