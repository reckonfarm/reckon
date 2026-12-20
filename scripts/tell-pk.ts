// ─── Tell PK, from PK's side (Block 56C) ──────────────────────────────────────
//
// What people sent through Tell PK, and the way to tell one of them "you asked
// for this, it's in". From the terminal:
//
//   npx tsx scripts/tell-pk.ts                    # the last 30 messages, newest first. READ-ONLY.
//   npx tsx scripts/tell-pk.ts --all              # Test Ranch, SMOKE-FAST, RLS-TEST and AUDIT rows too
//   npx tsx scripts/tell-pk.ts ship <id> "note"   # mark it shipped today, with the note he will read
//   npx tsx scripts/tell-pk.ts unship <id>        # clear shipped_at, shipped_note, shipped_seen_at
//
// The id is the number at the start of a row in the list — the table's own,
// whole, so one id is one message and never two.
//
// The note is PK's own words: one line of plain text, 140 characters at most.
// `ship` prints the message and the note back and asks before it writes. A
// message with no person on it cannot be shipped to anyone.
//
// It writes to the feedback table only, and to three columns only:
// shipped_at, shipped_note, shipped_seen_at. Everything else here is a read.
//
// Needs .env.local: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. No value
// from it is ever printed.

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { createClient } from '@supabase/supabase-js'
import { RANCH_TZ } from '../lib/jobs/format'
import { SHIPPED_SHOW_DAYS, checkNote, shippedShows } from '../lib/shipped'

for (const f of ['.env', '.env.local']) {
  const p = resolve(process.cwd(), f)
  if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL, SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!URL_ || !SERVICE) { console.error('tell-pk: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing (.env.local)'); process.exit(2) }
const db = createClient(URL_, SERVICE, { auth: { autoRefreshToken: false, persistSession: false } })

const LIST = 30
// Not anybody's ranch, not anybody's message: the standing test ranch and every suite's fixture.
const NOT_A_RANCH = /^Test Ranch$|^SMOKE-|^RLS-TEST-|AUDIT|^Audit\b/i
const NOT_A_PERSON = /^(smoke-fast|rls-test)[^@]*@dryline\.farm$|\+test(ranch|hand)?@|audit/i
const NOT_A_MESSAGE = /SMOKE-FAST|RLS-TEST|\bAUDIT\b/

interface Row {
  id: number; user_id: string | null; ranch_id: string | null; sentiment: string | null; message: string | null
  created_at: string; shipped_at: string | null; shipped_note: string | null; shipped_seen_at: string | null
}
const COLS = 'id, user_id, ranch_id, sentiment, message, created_at, shipped_at, shipped_note, shipped_seen_at'
const THUMB: Record<string, string> = { positive: 'thumb up', neutral: 'so-so', negative: 'thumb down' }
const day = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: RANCH_TZ, month: 'short', day: 'numeric', year: 'numeric' })
const pad = (s: string, n: number) => (s.length >= n ? s : s + ' '.repeat(n - s.length))
const one = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()

/** Who and where, for a handful of rows. Reads only. */
async function names(rows: Row[]) {
  const { data: ranches } = await db.from('ranches').select('id, name')
  const ranchName = new Map<string, string>(((ranches ?? []) as { id: string; name: string | null }[]).map(r => [r.id, String(r.name ?? '(no name)')]))
  const ids = [...new Set(rows.map(r => r.user_id).filter((v): v is string => !!v))]
  const person = new Map<string, { name: string; email: string }>()
  const homeRanch = new Map<string, string>()
  if (ids.length) {
    const { data: profiles } = await db.from('profiles').select('id, display_name, full_name, email').in('id', ids)
    for (const p of (profiles ?? []) as { id: string; display_name: string | null; full_name: string | null; email: string | null }[]) {
      const email = typeof p.email === 'string' ? p.email : ''
      const n = [p.display_name, p.full_name, email.split('@')[0]].find(v => typeof v === 'string' && v.trim())
      person.set(p.id, { name: n ? String(n).trim() : `person ${p.id.slice(0, 8)}`, email })
    }
    const { data: members } = await db.from('ranch_members').select('ranch_id, user_id, created_at').in('user_id', ids).order('created_at', { ascending: true })
    for (const m of (members ?? []) as { ranch_id: string; user_id: string }[]) if (!homeRanch.has(m.user_id)) homeRanch.set(m.user_id, m.ranch_id)
  }
  const who = (r: Row) => r.user_id ? (person.get(r.user_id)?.name ?? `person ${r.user_id.slice(0, 8)}`) : 'no person'
  // A row from before 076 carries no ranch: the person's own ranch stands in, and says it is a stand-in.
  const where = (r: Row) => {
    if (r.ranch_id) return ranchName.get(r.ranch_id) ?? '(a ranch that is gone)'
    const home = r.user_id ? homeRanch.get(r.user_id) : undefined
    return home ? `${ranchName.get(home) ?? '(a ranch that is gone)'} (his ranch now)` : 'no ranch'
  }
  const isTest = (r: Row) => NOT_A_RANCH.test(where(r).replace(/ \(his ranch now\)$/, '')) || NOT_A_PERSON.test(r.user_id ? (person.get(r.user_id)?.email ?? '') : '') || NOT_A_MESSAGE.test(r.message ?? '')
  return { who, where, isTest }
}

const mark = (r: Row) => r.shipped_seen_at ? `SEEN ${day(r.shipped_seen_at)}`
  : r.shipped_at ? `SHIPPED ${day(r.shipped_at)}${shippedShows(r.shipped_at) ? '' : ` (past ${SHIPPED_SHOW_DAYS} days, no longer shown)`}` : ''

async function list(all: boolean) {
  const { data, error } = await db.from('feedback').select(COLS).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(all ? LIST : 400)
  if (error) throw new Error(`feedback could not be read (${error.message}) — is migration 076 in?`)
  const rows = (data ?? []) as Row[]
  const n = await names(rows)
  const shown = (all ? rows : rows.filter(r => !n.isTest(r))).slice(0, LIST)
  const left = all ? 0 : rows.length - rows.filter(r => !n.isTest(r)).length
  console.log(`\nTELL PK — the last ${shown.length} message${shown.length === 1 ? '' : 's'}, newest first${all ? ', test rows included (--all)' : ` · ${left} test row${left === 1 ? '' : 's'} left out (pass --all to see them)`}`)
  if (!shown.length) { console.log('  Nothing yet.\n'); return }
  const idW = Math.max(2, ...shown.map(r => String(r.id).length)), dayW = Math.max(...shown.map(r => day(r.created_at).length))
  const ranchW = Math.min(34, Math.max(5, ...shown.map(r => n.where(r).length))), whoW = Math.min(24, Math.max(6, ...shown.map(r => n.who(r).length)))
  console.log(`\n  ${pad('id', idW)}  ${pad('day', dayW)}  ${pad('ranch', ranchW)}  ${pad('person', whoW)}  ${pad('thumb', 10)}  words`)
  for (const r of shown) {
    console.log(`  ${pad(String(r.id), idW)}  ${pad(day(r.created_at), dayW)}  ${pad(n.where(r), ranchW)}  ${pad(n.who(r), whoW)}  ${pad(r.sentiment ? (THUMB[r.sentiment] ?? r.sentiment) : '—', 10)}  ${one(r.message) || '(no words)'}`)
    const m = mark(r)
    if (m) console.log(`  ${' '.repeat(idW)}  ${m}${r.shipped_note ? ` — "${r.shipped_note}"` : ''}`)
  }
  console.log('')
}

/** One message by its number. A word that is not a whole number, or a number no row has, is refused. */
async function find(raw: string | undefined): Promise<Row> {
  if (!raw || !/^\d{1,15}$/.test(raw)) throw new Refused(`"${raw ?? ''}" is not a message id. The id is the number at the start of a row: npx tsx scripts/tell-pk.ts`)
  const { data, error } = await db.from('feedback').select(COLS).eq('id', Number(raw))
  if (error) throw new Error(`feedback could not be read (${error.message})`)
  const rows = (data ?? []) as Row[]
  if (rows.length === 0) throw new Refused(`No message has the id ${raw}. Nothing was written.`)
  if (rows.length > 1) throw new Refused(`${rows.length} messages match ${raw}: ${rows.map(r => `${r.id} (${day(r.created_at)})`).join(', ')}. Nothing was written.`)
  return rows[0]
}

function ask(q: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  return new Promise(done => {
    let answered = false
    rl.question(q, a => { answered = true; rl.close(); done(a.trim()) })
    rl.on('close', () => { if (!answered) done('') })   // no answer is a no
  })
}

class Refused extends Error {}

async function show(r: Row) {
  const n = await names([r])
  console.log(`\n  ${r.id} · ${day(r.created_at)} · ${n.where(r)} · ${n.who(r)}${r.sentiment ? ` · ${THUMB[r.sentiment] ?? r.sentiment}` : ''}`)
  console.log(`  He wrote: ${one(r.message) ? `"${one(r.message)}"` : '(a thumb, no words)'}`)
}

async function ship(rawId: string | undefined, rawNote: string | undefined, extra: string[]) {
  if (extra.length) throw new Refused('Put the note in quotes, as one piece:  ship <id> "note". Nothing was written.')
  const checked = checkNote(rawNote ?? '')
  if (!checked.ok) throw new Refused(`${checked.why} Nothing was written.`)
  const r = await find(rawId)
  await show(r)
  if (!r.user_id) throw new Refused('\nThis message has no person on it, so there is nobody to show it to. Nothing was written.')
  if (r.shipped_at) throw new Refused(`\nIt is already marked: ${mark(r)}${r.shipped_note ? ` — "${r.shipped_note}"` : ''}. To change it, unship it first. Nothing was written.`)
  console.log(`  Your note: "${checked.note}"  (${[...checked.note].length} of 140)\n`)
  const a = await ask('Mark this shipped? y/n ')
  if (!/^y(es)?$/i.test(a)) { console.log('Nothing was written.\n'); return }
  const { data, error } = await db.from('feedback').update({ shipped_at: new Date().toISOString(), shipped_note: checked.note, shipped_seen_at: null })
    .eq('id', r.id).is('shipped_at', null).select('id, shipped_at')
  if (error) throw new Error(`could not write (${error.message})`)
  if (!data || data.length !== 1) throw new Refused('It was marked by someone else while you were reading. Nothing was written.')
  console.log(`Marked shipped ${day(String(data[0].shipped_at))}. He sees it the next time he opens Today, for ${SHIPPED_SHOW_DAYS} days or until he taps Got it.\n`)
}

async function unship(rawId: string | undefined) {
  const r = await find(rawId)
  await show(r)
  if (!r.shipped_at && !r.shipped_note && !r.shipped_seen_at) { console.log('\nIt was not marked. Nothing was written.\n'); return }
  const was = mark(r)
  const { data, error } = await db.from('feedback').update({ shipped_at: null, shipped_note: null, shipped_seen_at: null }).eq('id', r.id).select('id')
  if (error) throw new Error(`could not write (${error.message})`)
  if (!data || data.length !== 1) throw new Error('nothing was changed')
  console.log(`\nCleared (it was ${was || 'part marked'}). The line no longer shows.\n`)
}

async function main() {
  const args = process.argv.slice(2)
  const all = args.includes('--all')
  const rest = args.filter(a => a !== '--all')
  if (rest.length === 0) return list(all)
  if (rest[0] === 'ship') return ship(rest[1], rest[2], rest.slice(3))
  if (rest[0] === 'unship' && rest.length === 2) return unship(rest[1])
  throw new Refused('Use:  npx tsx scripts/tell-pk.ts   |   ship <id> "note"   |   unship <id>')
}

main().then(() => process.exit(0)).catch(e => {
  if (e instanceof Refused) { console.error(e.message.startsWith('\n') ? e.message : `\n${e.message}`); console.error(''); process.exit(1) }
  console.error('tell-pk failed:', e instanceof Error ? e.message : e); process.exit(2)
})
