import 'server-only'
import { after } from 'next/server'
import { headers } from 'next/headers'
import { getCache } from '@vercel/functions'
import { ageWords } from '@/lib/age'

// ─── A public read, held and shared — and really refreshed (Block 54b) ───────
// The morning page's forecast, rain, sale and headlines are read once per
// county (or state) and the copy is shared by every visitor for a short while.
//
// Until Block 54b this was Next's unstable_cache with a revalidate. Past its
// time Next serves the copy and reads a fresh one behind it — but a dynamic
// render collects the refreshes it will keep the function alive for as soon as
// the page's shell is ready, and every one of these reads sits in a section
// that streams AFTER the shell. Their refreshes were never handed to
// waitUntil. On a quiet site the function was suspended mid-read; at the next
// request, minutes or days later, the read's own timeout fired at once
// ("revalidating cache with key: …" logged 80 ms into a request, for a 2.5 s
// bound). The copy never moved until two requests happened to land together:
// production was painting a forecast six days old.
//
// So the hold is explicit here:
//   · the copy lives in Vercel's Runtime Cache, read and written by us;
//   · past its hold the copy is still served, and the fresh read is handed to
//     after() — the supported way to finish work once the response has gone;
//   · a refresh that fails leaves the copy standing with its true read time,
//     and is a WARNING with the source and the county, not an error;
//   · a first read that fails is never kept.
//
// PUBLIC ONLY. A key is a county or a state. Nothing about a person or a ranch.

export interface Held<T> { value: T; /** ISO — when this copy was read from its source. */ readAt: string }

export interface HeldSpec {
  /** The source, as a log reads it: 'forecast', 'rain', 'sale', 'news'. */
  source: string
  /** What the copy is for — a county fips or a state. */
  key: string
  /** Seconds a copy is served before a fresh one is read behind it. */
  hold: number
  /** Seconds a copy may stand at all when every refresh fails. Past this there is no copy. */
  keep: number
}

const cache = () => getCache({ namespace: 'held-v1' })

/**
 * Where a copy is kept for this request: 'shared' is Vercel's Runtime Cache
 * (every instance sees one copy); 'memory' is the package's own fallback when
 * the platform hands it no cache — one copy per instance, which is all a local
 * build has. Painted beside the read time so a check can tell which it proved.
 */
export function heldStore(): 'shared' | 'memory' {
  try {
    const ctx = (globalThis as Record<symbol, { get?: () => { cache?: unknown } | undefined } | undefined>)[Symbol.for('@vercel/request-context')]
    return ctx?.get?.()?.cache ? 'shared' : 'memory'
  } catch { return 'memory' }
}
const inflight = new Map<string, Promise<unknown>>()
const lastFailed = new Map<string, number>()
const RETRY_AFTER_FAIL_MS = 30_000

/**
 * The hold in force for this request. Off production only, a check may shorten
 * it with `x-held-hold-s` so a copy can be watched going stale and coming back
 * inside one run; production ignores the header.
 */
export async function holdFor(base: number): Promise<number> {
  if (process.env.VERCEL_ENV === 'production') return base
  try {
    const n = Number((await headers()).get('x-held-hold-s'))
    return Number.isFinite(n) && n >= 1 && n <= base ? n : base
  } catch { return base }
}

const isHeld = (v: unknown): v is Held<unknown> =>
  !!v && typeof v === 'object' && typeof (v as Held<unknown>).readAt === 'string' && 'value' in (v as object)

async function readAndKeep<T>(id: string, spec: HeldSpec, read: () => Promise<T>): Promise<Held<T>> {
  const running = inflight.get(id) as Promise<Held<T>> | undefined
  if (running) return running
  const job = (async () => {
    const copy: Held<T> = { value: await read(), readAt: new Date().toISOString() }
    try { await cache().set(id, copy, { ttl: spec.keep, name: `held ${spec.source}` }) } catch { /* the copy is still good for this request */ }
    return copy
  })().finally(() => inflight.delete(id))
  inflight.set(id, job)
  return job
}

/**
 * The held copy for a source and key, or null when there is none and the read
 * failed. Never throws.
 */
export async function heldRead<T>(spec: HeldSpec, read: () => Promise<T>): Promise<Held<T> | null> {
  const id = `${spec.source}:${spec.key}`
  let copy: Held<T> | null = null
  try { const got = await cache().get(id); if (isHeld(got)) copy = got as Held<T> } catch { /* no cache → read now */ }

  if (!copy) {
    // A source that just failed is not asked again by every request behind it.
    if (Date.now() - (lastFailed.get(id) ?? 0) < RETRY_AFTER_FAIL_MS) return null
    try { const fresh = await readAndKeep(id, spec, read); lastFailed.delete(id); return fresh } catch (err) {
      lastFailed.set(id, Date.now())
      console.warn(`[held] ${spec.source} read failed with no copy to serve key=${spec.key}: ${err instanceof Error ? err.message : String(err)}`)
      return null
    }
  }

  const ageMs = Date.now() - Date.parse(copy.readAt)
  const hold = await holdFor(spec.hold)
  if (ageMs > hold * 1_000 && Date.now() - (lastFailed.get(id) ?? 0) > RETRY_AFTER_FAIL_MS) {
    const served = copy.readAt
    const refresh = readAndKeep(id, spec, read).then(
      () => { lastFailed.delete(id) },
      (err: unknown) => {
        lastFailed.set(id, Date.now())
        console.warn(`[held] ${spec.source} refresh failed, the copy read ${served} stays key=${spec.key}: ${err instanceof Error ? err.message : String(err)}`)
      },
    )
    // The response does not wait for this; the function does.
    try { after(refresh) } catch { /* outside a request (a script): the read simply runs */ }
  }
  return copy
}

/**
 * How old a held copy is, in words — or null while it is no older than it
 * would be on a good day (twice its hold: one hold, plus the refresh behind
 * it). Past that the source has been failing, and the page says so.
 */
export function heldAge(readAt: string, holdSeconds: number, nowMs: number = Date.now()): string | null {
  // Block 65: the exact age decides whether to speak; ageWords rounds the words down, never up.
  const min = (nowMs - Date.parse(readAt)) / 60_000
  // Under a whole minute there is no age to say: "read 0 min ago" is not a sentence.
  if (!Number.isFinite(min) || min < 1 || min <= (holdSeconds * 2) / 60) return null
  return `read ${ageWords(min)} ago`
}
/** Minutes since a copy was read — exact, so a threshold is judged on the real age; ageWords rounds the words down. */
export function ageMinutes(readAt: string, nowMs: number = Date.now()): number {
  const min = (nowMs - Date.parse(readAt)) / 60_000
  return Number.isFinite(min) ? min : 0
}
export { ageWords }

/**
 * The clock a page states an age against. Off production only, a check may
 * push it forward with `x-held-age-h` (hours), so a copy can be seen old —
 * the words a late snapshot paints — without an old row being written
 * anywhere. Production ignores the header.
 */
export async function ageNow(): Promise<number> {
  if (process.env.VERCEL_ENV === 'production') return Date.now()
  try {
    const h = Number((await headers()).get('x-held-age-h'))
    return Number.isFinite(h) && h > 0 && h <= 24 * 60 ? Date.now() + h * 3_600_000 : Date.now()
  } catch { return Date.now() }
}
