// ─── PK's Tell PK script, proven (Block 56C) ──────────────────────────────────
//
//   npx tsx scripts/tell-pk-harness.ts
//
// Runs scripts/tell-pk.ts the way PK does — from the terminal, answering its
// question on the keyboard — against rows this harness makes and removes: a
// SMOKE-FAST person on a SMOKE-FAST ranch, one message with words, one with no
// person on it. Nothing real is read for a verdict and nothing real is written.
//
//   list      leaves the SMOKE-FAST rows out; --all shows them, newest first
//   ship      answering n writes nothing; answering y writes the note and the day
//   ship      a 141-character note is refused with the count, nothing written
//   ship      a message with no person is refused, nothing written
//   ship      an id no row has, and a word that is not an id, are refused
//   unship    clears shipped_at, shipped_note and shipped_seen_at

import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { suiteIdentity } from './lib/suite-guard'

for (const f of ['.env', '.env.local']) {
  const p = resolve(process.cwd(), f)
  if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })

const EMAIL = 'smoke-fast-tellpk@dryline.farm'
const RANCH = 'SMOKE-FAST tell-pk ranch'
const MARK = 'SMOKE-FAST tell-pk-harness'
const WORDS = 'SMOKE-FAST harness: the hay page should say which stack'
const NOTE = 'The hay page names the stack now.'

const results: { name: string; ok: boolean; detail: string }[] = []
const record = (name: string, ok: boolean, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`) }
const run = (args: string[], input = '') => {
  const r = spawnSync('npx', ['tsx', 'scripts/tell-pk.ts', ...args], { encoding: 'utf8', input, timeout: 90_000 })
  return { code: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}
const tail = (s: string) => s.replace(/\s+/g, ' ').trim().slice(-120)

async function sweep() {
  await admin.from('feedback').delete().eq('url', MARK)
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 })
  const ids = (users?.users ?? []).filter(u => u.email === EMAIL).map(u => u.id)
  if (ids.length) { await admin.from('ranch_members').delete().in('user_id', ids); await admin.from('profiles').delete().in('id', ids) }
  await admin.from('ranches').delete().eq('name', RANCH)
  for (const id of ids) await admin.auth.admin.deleteUser(id)
}

async function main() {
  console.log(`\nDryline — Tell PK script harness\n`)
  await sweep()
  try {
    const { data: created, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true, user_metadata: { smoke: true } })
    if (error || !created.user) throw new Error(`createUser: ${error?.message}`)
    const uid = created.user.id
    await admin.from('profiles').upsert({ id: uid, email: EMAIL })
    const { data: ranch, error: rErr } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
    if (rErr) throw new Error(`ranch: ${rErr.message}`)
    await admin.from('ranch_members').insert({ ranch_id: ranch.id, user_id: uid, role: 'owner' })
    const mk = async (row: Record<string, unknown>) => Number(((await admin.from('feedback').insert({ page_path: '/today', url: MARK, ...row }).select('id').single()).data as { id?: number } | null)?.id ?? 0)
    const withPerson = await mk({ user_id: uid, ranch_id: ranch.id, message: WORDS })
    const noPerson = await mk({ user_id: null, ranch_id: null, message: 'SMOKE-FAST harness: sent with nobody signed in' })
    if (!withPerson || !noPerson) throw new Error('the two feedback rows could not be made')
    type Row = { shipped_at: string | null; shipped_note: string | null; shipped_seen_at: string | null; message: string | null; user_id: string | null }
    const row = async (id: number) => ((await admin.from('feedback').select('shipped_at, shipped_note, shipped_seen_at, message, user_id').eq('id', id).maybeSingle()).data ?? null) as Row | null
    const clean = (r: Row | null) => !!r && r.shipped_at === null && r.shipped_note === null && r.shipped_seen_at === null

    // list
    const plain = run([]), all = run(['--all'])
    const lineOf = (out: string, id: number) => out.split('\n').find(l => new RegExp(`^\\s+${id}\\s`).test(l)) ?? ''
    record('list: the SMOKE-FAST rows are left out, and --all shows them with the day, the ranch, the person and the words',
      plain.code === 0 && all.code === 0 && !lineOf(plain.out, withPerson) && !lineOf(plain.out, noPerson) && lineOf(all.out, withPerson).includes(RANCH) && lineOf(all.out, withPerson).includes(WORDS) && lineOf(all.out, withPerson).includes('smoke-fast-tellpk') && /no person/.test(lineOf(all.out, noPerson)),
      `plain exit ${plain.code}, --all exit ${all.code} · --all row: "${lineOf(all.out, withPerson).trim().slice(0, 150)}"`)

    // ship, answering n
    const no = run(['ship', String(withPerson), NOTE], 'n\n')
    record('ship: it prints the message and the note back and asks; answering n writes nothing',
      no.code === 0 && no.out.includes(WORDS) && no.out.includes(NOTE) && /Mark this shipped\? y\/n/.test(no.out) && /Nothing was written/.test(no.out) && clean(await row(withPerson)), `exit ${no.code} · "${tail(no.out)}"`)

    // the refusals
    const long = run(['ship', String(withPerson), 'x'.repeat(141)], 'y\n')
    record('ship: a 141-character note is refused with the count, and nothing is written',
      long.code === 1 && /141 characters\. 140 at most\./.test(long.out) && !/Mark this shipped/.test(long.out) && clean(await row(withPerson)), `exit ${long.code} · "${tail(long.out)}"`)
    const exact = run(['ship', String(withPerson), 'x'.repeat(140)], 'n\n')
    record('ship: a 140-character note is taken as far as the question', exact.code === 0 && /Mark this shipped\? y\/n/.test(exact.out) && clean(await row(withPerson)), `exit ${exact.code} · "${tail(exact.out)}"`)
    const nobody = run(['ship', String(noPerson), NOTE], 'y\n')
    record('ship: a message with no person on it is refused — it says so and writes nothing',
      nobody.code === 1 && /no person on it/.test(nobody.out) && !/Mark this shipped/.test(nobody.out) && clean(await row(noPerson)), `exit ${nobody.code} · "${tail(nobody.out)}"`)
    const missing = run(['ship', '987654321012', NOTE], 'y\n'), word = run(['ship', 'abc', NOTE], 'y\n')
    record('ship: an id no message has, and a word that is not an id, are refused',
      missing.code === 1 && /No message has the id/.test(missing.out) && word.code === 1 && /is not a message id/.test(word.out), `no such id: exit ${missing.code} · not an id: exit ${word.code}`)

    // ship, answering y
    const yes = run(['ship', String(withPerson), NOTE], 'y\n')
    const shipped = await row(withPerson)
    record('ship: answering y marks it shipped today with the note — those columns and nothing else',
      yes.code === 0 && /Marked shipped/.test(yes.out) && !!shipped?.shipped_at && Date.now() - Date.parse(shipped.shipped_at) < 120_000 && shipped.shipped_note === NOTE && shipped.shipped_seen_at === null && shipped.message === WORDS && shipped.user_id === uid,
      `exit ${yes.code} · shipped_at ${shipped?.shipped_at ? 'now' : 'EMPTY'} · note "${shipped?.shipped_note}" · words ${shipped?.message === WORDS ? 'untouched' : 'CHANGED'}`)
    const twice = run(['ship', String(withPerson), 'Another note.'], 'y\n')
    record('ship: a message already marked is refused until it is unshipped', twice.code === 1 && /already marked/.test(twice.out) && (await row(withPerson))?.shipped_note === NOTE, `exit ${twice.code} · "${tail(twice.out)}"`)
    const listed = run(['--all'])
    record('list: a shipped message says SHIPPED and its day', /SHIPPED [A-Z][a-z]{2} \d{1,2}, \d{4}/.test(listed.out.slice(listed.out.indexOf(lineOf(listed.out, withPerson)))), `"${tail(listed.out.slice(listed.out.indexOf(lineOf(listed.out, withPerson)), listed.out.indexOf(lineOf(listed.out, withPerson)) + 400).split('\n').slice(0, 2).join(' | '))}"`)

    // unship — after a "seen" mark, so all three columns have something to clear
    await admin.from('feedback').update({ shipped_seen_at: new Date().toISOString() }).eq('id', withPerson)
    const seenList = run(['--all'])
    const un = run(['unship', String(withPerson)])
    const after = await row(withPerson)
    record('unship: clears shipped_at, shipped_note and shipped_seen_at, and leaves the words and the person',
      /SEEN /.test(seenList.out) && un.code === 0 && /Cleared/.test(un.out) && clean(after) && after?.message === WORDS && after?.user_id === uid, `exit ${un.code} · "${tail(un.out)}" · columns ${clean(after) ? 'all empty' : 'NOT EMPTY'}`)

    console.log(`\n── what PK sees: npx tsx scripts/tell-pk.ts --all (this harness's two rows) ──`)
    for (const id of [withPerson, noPerson]) console.log(lineOf(run(['--all']).out, id))
  } finally {
    await sweep()
  }
  const fails = results.filter(r => !r.ok).length
  console.log(`\n${results.length - fails} PASS · ${fails} FAIL${fails ? '  — BLOCKED' : ''}  —  ${suiteIdentity()}\n`)
  process.exit(fails ? 1 : 0)
}

main().catch(async e => { console.error('tell-pk-harness crashed:', e instanceof Error ? e.message : e); try { await sweep() } catch { /* best effort */ } process.exit(2) })
