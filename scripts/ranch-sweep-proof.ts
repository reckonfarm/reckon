// ─── Proof: a suite's cleanup deletes its own ranches and nobody else's ───────
// Plants four ranches under EACH suite's own prefix, lets the real suite run,
// then reads what stands. Every ranch here is made by this script and goes by id.
//   npx tsx scripts/ranch-sweep-proof.ts plant  <state.json>
//   …run the suite(s), one at a time…
//   npx tsx scripts/ranch-sweep-proof.ts check  <state.json> <fast|daily|markets|rls>
//   npx tsx scripts/ranch-sweep-proof.ts remove <state.json>
// a  one member outside the suite's list, beside one inside it   → must survive
// b  no members at all                                           → must survive
// c2 a run that died: the suite's own account, a bunch on a place → must be gone
// (c, the ranch a run makes itself, is on the suite's own "ranch deleted" lines.)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { leftoverVerdict } from './lib/ranch-sweep'
for (const l of readFileSync('.env.local', 'utf8').split('\n')) { const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l); if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '') }
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })

const OUTSIDER = 'sweep-proof-outsider@dryline.farm'   // on no suite's list
const SUITES: Record<string, { prefix: string; email: string }> = {
  fast: { prefix: 'SMOKE-FAST', email: 'smoke-fast@dryline.farm' },
  daily: { prefix: 'SMOKE-DAILY-LOOP', email: 'smoke-daily-loop@dryline.farm' },
  markets: { prefix: 'SMOKE-MARKETS', email: 'smoke-markets@dryline.farm' },
  rls: { prefix: 'RLS-TEST-', email: 'rls-test-a@dryline.farm' },
}
interface State { outsider: string; ranches: { suite: string; part: string; id: string; name: string }[] }
const [mode, file, only] = process.argv.slice(2)
let bad = 0
const say = (ok: boolean, line: string) => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${line}`) }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const must = (r: { data: any; error: { message: string } | null }, what: string): any => { if (r.error) throw new Error(`${what}: ${r.error.message}`); return r.data }

function verdicts() {
  const P = 'SMOKE-FAST', T = ['t1', 't2']
  const go = (n: string, m: string[], total = m.length) => leftoverVerdict(n, P, m, total, T).go
  say(go('SMOKE-FAST ranch', ['t1']) && go('SMOKE-FAST ranch', ['t1', 't2']), 'verdict: every member a test account → goes')
  say(!go('SMOKE-FAST ranch', ['t1', 'x']) && !go('SMOKE-FAST ranch', ['x']), 'verdict: any member outside the list → stays')
  say(!go('SMOKE-FAST ranch', []), 'verdict: no members → stays')
  say(!go('SMOKE-FAST ranch', ['t1'], 2), 'verdict: a member list cut short → stays')
  say(!go('My SMOKE-FAST ranch', ['t1']) && !go('smoke-fast ranch', ['t1']), 'verdict: the name does not START with the prefix → stays')
}

async function plant() {
  if (existsSync(file)) throw new Error(`${file} exists — remove what it lists first`)
  const mk = async (email: string) => must(await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { smoke: true } }) as { data: { user: { id: string } } | null; error: { message: string } | null }, email).user.id
  const st: State = { outsider: await mk(OUTSIDER), ranches: [] }
  const save = () => writeFileSync(file, JSON.stringify(st, null, 1))
  save()
  for (const [suite, s] of Object.entries(SUITES)) {
    const own = await mk(s.email)
    const ranch = async (part: string, tail: string, members: string[]) => {
      const name = `${s.prefix}${tail}`
      const id = must(await admin.from('ranches').insert({ name }).select('id').single(), name).id as string
      st.ranches.push({ suite, part, id, name }); save()
      for (const u of members) must(await admin.from('ranch_members').insert({ ranch_id: id, user_id: u, role: 'owner' }).select('ranch_id'), `member of ${name}`)
      return id
    }
    await ranch('a', ' proof a outside member', [own, st.outsider])
    await ranch('b', ' proof b no members', [])
    const c = await ranch('c2', ' proof c died', [own])
    const pl = must(await admin.from('places').insert({ user_id: own, ranch_id: c, name: `${s.prefix} proof pasture`, kind: 'pasture' }).select('id').single(), 'place').id as string
    must(await admin.from('herd_lots').insert({ id: randomUUID(), ranch_id: c, class: 'cows', name: `${s.prefix} proof bunch`, head_count: 5, avg_weight: 1100, weight_unit: 'lb', place_id: suite === 'markets' ? null : pl, created_by: own, updated_by: own }).select('id'), 'bunch')
  }
  console.log(`planted ${st.ranches.length} ranches, ids in ${file}`)
}

async function check() {
  const st = JSON.parse(readFileSync(file, 'utf8')) as State
  for (const r of st.ranches.filter(x => x.suite === only)) {
    const stands = must(await admin.from('ranches').select('id, name').eq('id', r.id), 'read').length === 1
    const m = must(await admin.from('ranch_members').select('user_id').eq('ranch_id', r.id), 'members') as { user_id: string }[]
    if (r.part === 'c2') say(!stands, `${only} ${r.part}: a leftover of the suite's own account is gone — "${r.name}" ${r.id}`)
    else say(stands && (r.part === 'b' || m.some(x => x.user_id === st.outsider)), `${only} ${r.part}: still stands${r.part === 'a' ? ', its outside member still on it' : ''} — "${r.name}" ${r.id}`)
  }
  const mine = new Set(st.ranches.map(r => r.id)), p = SUITES[only].prefix
  const others = (must(await admin.from('ranches').select('id, name').like('name', `${p}%`), 'list') as { id: string; name: string }[]).filter(r => !mine.has(r.id))
  say(others.length === 0, `${only} c: no ranch the run made is left${others.length ? ` — ${others.map(r => `${r.name} ${r.id}`).join(', ')}` : ''}`)
}

async function remove() {
  const st = JSON.parse(readFileSync(file, 'utf8')) as State
  for (const r of st.ranches) {
    const { data, error } = await admin.from('ranches').delete().eq('id', r.id).eq('name', r.name).select('id')
    if (error) say(false, `${r.name} ${r.id}: ${error.message}`)
    else if (data?.length) say(true, `removed by id: "${r.name}" ${r.id}`)
  }
  const { error } = await admin.auth.admin.deleteUser(st.outsider)
  say(!error, `the outside account is removed${error ? `: ${error.message}` : ''}`)
  const all = must(await admin.from('ranches').select('id, name'), 'list') as { name: string }[]
  const left = all.filter(r => /^(SMOKE-|RLS-TEST-)/.test(r.name))
  say(left.length === 0, `no test ranch stands — ${all.length} ranches in all, ${left.length} with a suite's name`)
}
const run = { plant: async () => { verdicts(); if (!bad) await plant() }, check, remove }[mode as 'plant']
if (!run || !file || (mode === 'check' && !SUITES[only])) { console.error('usage: ranch-sweep-proof.ts plant|check|remove <state.json> [fast|daily|markets|rls]'); process.exit(2) }
run().then(() => process.exit(bad ? 1 : 0), e => { console.error(e instanceof Error ? e.message : e); process.exit(2) })
