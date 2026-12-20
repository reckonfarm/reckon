// ─── The scorecard: who opened the app, and who put anything in it (Block 55) ──
//
// PK's read, from the terminal. READ-ONLY: it selects and prints, nothing else.
//
//   npx tsx scripts/scorecard.ts              # each real ranch, the last 4 full weeks + this week so far
//   npx tsx scripts/scorecard.ts --weeks 8
//   npx tsx scripts/scorecard.ts --all        # Test Ranch, SMOKE-, AUDIT and RLS-TEST ranches too
//
// For each ranch and each week (Monday to Sunday, on the ranch's own day):
//   · who opened the app, and on how many days            (app_opens, migration 076)
//   · what each person recorded that week                 (events a person made — never a device's)
//   · "Still right" answers, on their own line            (they confirm, they do not record)
//   · who was on the crew and did not open at all
// A week is counted by the day an entry was MADE, not the day it is about.
//
// Needs .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. No value
// from it is ever printed.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { dayKey, todayKey, RANCH_TZ } from '../lib/jobs/format'

for (const f of ['.env', '.env.local']) {
  const p = resolve(process.cwd(), f)
  if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !SERVICE) { console.error('scorecard: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing (.env.local)'); process.exit(2) }
const db = createClient(URL_, SERVICE, { auth: { autoRefreshToken: false, persistSession: false } })

const args = process.argv.slice(2)
const ALL = args.includes('--all')
const wi = args.indexOf('--weeks')
const WEEKS = Math.min(52, Math.max(1, Number(wi >= 0 ? args[wi + 1] : 4) || 4))

// Ranches that are not anybody's ranch: the standing test ranch and every suite's fixture.
const NOT_A_RANCH = /^Test Ranch$|^SMOKE-|^RLS-TEST-|AUDIT|^Audit\b/i
// Rows no person made, and the one a person makes that is an answer, not an entry.
const NOT_AN_ENTRY = new Set(['bump', 'alert', 'rls_test'])
const STILL_RIGHT = 'usual_ok'

const DAY_MS = 86_400_000
const noon = (key: string) => Date.parse(`${key}T12:00:00Z`)
const add = (key: string, n: number) => new Date(noon(key) + n * DAY_MS).toISOString().slice(0, 10)
const monday = (key: string) => add(key, -((new Date(noon(key)).getUTCDay() + 6) % 7))
const label = (key: string) => new Date(noon(key)).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
const pad = (s: string, n: number) => (s.length >= n ? s : s + ' '.repeat(n - s.length))
const days = (n: number) => (n === 1 ? '1 day' : `${n} days`)

interface Week { from: string; to: string; soFar: boolean }

async function pages<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = []
  for (let at = 0; ; at += 1000) {
    const { data, error } = await build(at, at + 999)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < 1000) return out
  }
}

async function main() {
  const today = todayKey()
  const thisMonday = monday(today)
  const weeks: Week[] = []
  for (let i = WEEKS; i >= 1; i--) weeks.push({ from: add(thisMonday, -7 * i), to: add(thisMonday, -7 * i + 6), soFar: false })
  weeks.push({ from: thisMonday, to: today, soFar: true })
  const first = weeks[0].from

  const { data: ranches, error: rErr } = await db.from('ranches').select('id, name, created_at').order('created_at', { ascending: true })
  if (rErr) throw new Error(`ranches: ${rErr.message}`)
  const shown = (ranches ?? []).filter(r => ALL || !NOT_A_RANCH.test(String(r.name ?? '')))
  const left = (ranches ?? []).length - shown.length

  // Opens. A database without 076 has no such table: say so, and still print the entries.
  type Open = { ranch_id: string; user_id: string; day: string; opens: number; installed: boolean }
  let opens: Open[] = [], opensNote = ''
  try {
    opens = await pages<Open>((a, b) => db.from('app_opens').select('ranch_id, user_id, day, opens, installed').gte('day', first).order('day', { ascending: true }).range(a, b))
    const { data: oldest } = await db.from('app_opens').select('day').order('day', { ascending: true }).limit(1).maybeSingle()
    opensNote = oldest?.day ? `Opens are recorded from ${label(String(oldest.day))}. Before that day nothing was kept, so an empty week before it says nothing about use.` : 'No open has been recorded yet. Every "did not open" below is because nothing has been kept so far.'
  } catch (e) {
    opensNote = `OPENS COULD NOT BE READ (${e instanceof Error ? e.message : e}) — is migration 076 in? Entries below are still right.`
  }

  type Ev = { ranch_id: string; user_id: string | null; type: string; ts: string; created_at: string | null; ingested_at: string | null }
  const since = new Date(noon(first) - 2 * DAY_MS).toISOString()
  const events = shown.length ? await pages<Ev>((a, b) => db.from('events').select('ranch_id, user_id, type, ts, created_at, ingested_at')
    .in('ranch_id', shown.map(r => r.id)).is('device_id', null).is('deleted_at', null).is('voided_at', null).is('superseded_by', null)
    .or(`created_at.gte.${since},and(created_at.is.null,ingested_at.gte.${since})`).order('ts', { ascending: true }).range(a, b)) : []

  const { data: members } = await db.from('ranch_members').select('ranch_id, user_id, role, created_at')
  const { data: profiles } = await db.from('profiles').select('id, display_name, full_name, email')
  const nameOf = new Map<string, string>()
  for (const p of profiles ?? []) {
    const n = [p.display_name, p.full_name, typeof p.email === 'string' ? p.email.split('@')[0] : null].find(v => typeof v === 'string' && v.trim())
    if (n) nameOf.set(String(p.id), String(n).trim())
  }
  const who = (id: string) => nameOf.get(id) ?? `person ${id.slice(0, 8)}`

  const now = new Date().toLocaleString('en-US', { timeZone: RANCH_TZ, month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
  console.log(`\nDRYLINE SCORECARD — the last ${WEEKS} full week${WEEKS === 1 ? '' : 's'} and this week so far · weeks run Monday to Sunday on the ranch's day · read ${now}`)
  console.log(opensNote)
  console.log(ALL ? 'Every ranch, test ranches included (--all).' : `${left} test ranch${left === 1 ? '' : 'es'} left out (pass --all to see them).`)

  for (const r of shown) {
    const crew = (members ?? []).filter(m => m.ranch_id === r.id)
    console.log(`\n${'═'.repeat(78)}\n${String(r.name ?? '(no name)').toUpperCase()} — ${crew.length} on the crew`)
    for (const w of weeks) {
      const inWeek = (d: string) => d >= w.from && d <= w.to
      const wOpens = opens.filter(o => o.ranch_id === r.id && inWeek(String(o.day)))
      const wEvents = events.filter(e => e.ranch_id === r.id && e.user_id && !NOT_AN_ENTRY.has(e.type) && inWeek(dayKey(e.created_at ?? e.ingested_at ?? e.ts)))
      const onCrew = crew.filter(m => dayKey(String(m.created_at)) <= w.to)
      const people = [...new Set([...onCrew.map(m => String(m.user_id)), ...wOpens.map(o => o.user_id), ...wEvents.map(e => String(e.user_id))])]
      console.log(`\n  Week of ${label(w.from)} – ${label(w.to)}${w.soFar ? '  (so far)' : ''}`)
      if (!people.length) { console.log('    nobody was on the crew yet'); continue }
      const nameW = Math.max(6, ...people.map(p => who(p).length))
      console.log(`    ${pad('person', nameW)}  ${pad('opened', 26)}  ${pad('entries', 8)}  Still right`)
      const rows = people.map(p => {
        const mine = wOpens.filter(o => o.user_id === p)
        const icon = mine.filter(o => o.installed).length
        const entries = wEvents.filter(e => e.user_id === p && e.type !== STILL_RIGHT).length
        const right = wEvents.filter(e => e.user_id === p && e.type === STILL_RIGHT).length
        return { p, opened: mine.length, icon, entries, right }
      }).sort((a, b) => b.opened - a.opened || b.entries - a.entries || who(a.p).localeCompare(who(b.p)))
      for (const x of rows) {
        const opened = x.opened ? `${days(x.opened)}${x.icon ? ` (${x.icon} from the icon)` : ''}` : 'did not open'
        console.log(`    ${pad(who(x.p), nameW)}  ${pad(opened, 26)}  ${pad(String(x.entries), 8)}  ${x.right}`)
      }
      const quiet = onCrew.map(m => String(m.user_id)).filter(p => !wOpens.some(o => o.user_id === p))
      console.log(`    Opened: ${rows.filter(x => x.opened).length} of ${onCrew.length} on the crew · entries ${rows.reduce((s, x) => s + x.entries, 0)} · Still right ${rows.reduce((s, x) => s + x.right, 0)}`)
      console.log(`    On the crew and did not open: ${quiet.length ? quiet.map(who).join(', ') : 'nobody'}`)
    }
  }
  console.log('')
}

main().catch(e => { console.error('scorecard failed:', e instanceof Error ? e.message : e); process.exit(1) })
