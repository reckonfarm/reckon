// ─── Block 72 harness — pair out, and what is left, from the database ────────
//
// Some head leave one bunch and JOIN another. No migration: 071's split already
// takes a group that names a bunch that stands, and 066/067 already put both
// bunches back when the working is deleted. The only honest way to say so is to
// RUN IT — this rebuilds production's schema on an embedded Postgres (as
// scripts/split-harness.ts does), applies 066, 067, 071 and 072 as they are in
// the repo, and calls record_group_action for every line of the order's table,
// with the request shape the sheet really sends (lib/cattle/join joinBody).
//
// Every word checked is made by lib/cattle/join — the same functions the sheet,
// the receipt, the card and the record call.
//
//   npx tsx scripts/join-harness.ts
//
// Self-checking, nonzero exit on any failure. Needs NEXT_PUBLIC_SUPABASE_URL +
// SUPABASE_SERVICE_ROLE_KEY in .env.local (the schema is READ from production's
// API document — no row is ever read or written there).

import { readFileSync, rmSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import EmbeddedPostgres from 'embedded-postgres'
import postgres from 'postgres'
import { baselineDdl, statements, STUBS } from './lib/embedded-schema'
import { splitRefusal } from '../lib/cattle/split'
import { calvingLine, calvingRowWords, heldHeads, joinBody, joinLine, joinReceipt, leftLine, moveOf, pairedOut, sinceLine, JOIN_KIND_WORDS, type Move } from '../lib/cattle/join'
import { countVerdict, entryOf, trailLine, trailOf, type CountEntry } from '../lib/cattle/counts'
import { suiteIdentity } from './lib/suite-guard'

let failures = 0
const check = (name: string, want: string, got: string, ok = want === got) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n      want  ${want}\n      got   ${got}`)
  if (!ok) failures++
}

const DIR = resolve(process.env.SCRATCH_DIR ?? '/tmp', `dryline-join-${process.pid}`)
const PORT = 54629 + (process.pid % 100)
const RANCH = '00000000-0000-4000-8000-000000000001', OTHER_RANCH = '00000000-0000-4000-8000-000000000002'
const USER = '00000000-0000-4000-8000-0000000000aa'
const HEAVIES = '00000000-0000-4000-8000-0000000000b0', NORTH = '00000000-0000-4000-8000-0000000000b1', SOUTH = '00000000-0000-4000-8000-0000000000b2'
const THEIRS = '00000000-0000-4000-8000-0000000000c0', GONE = '00000000-0000-4000-8000-0000000000b9'
// Read on Mar 3 of the calving year, at noon on the ranch.
const NOW = Date.parse('2027-03-03T19:00:00Z')
const day = (d: string) => `${d}T17:00:00Z`

type Answer = { ok: boolean; reason?: string; message?: string; duplicate?: boolean; payload?: Record<string, unknown> }
type Ev = { id: string; ts: string; type: string; payload: Record<string, unknown> }

async function main() {
  mkdirSync(DIR, { recursive: true })
  const pg = new EmbeddedPostgres({ databaseDir: DIR, user: 'postgres', password: 'postgres', port: PORT, persistent: false, onLog: () => {}, onError: () => {} })
  await pg.initialise()
  await pg.start()
  await pg.createDatabase('dryline')
  const sql = postgres({ host: '127.0.0.1', port: PORT, user: 'postgres', password: 'postgres', database: 'dryline', max: 1, onnotice: () => {}, prepare: false })
  try {
    for (const st of statements(STUBS)) await sql.unsafe(st)
    const base = await baselineDdl()
    for (const st of base.ddl) await sql.unsafe(st)
    await sql.unsafe(`alter table public.herd_lots disable row level security`)
    await sql.unsafe(`alter table public.events disable row level security`)
    // The projection (066, 067), the split (071) and the function as production runs it (072) — the files, untouched.
    for (const f of ['066_head_count_projection.sql', '067_projection_ranch_scoped.sql', '071_split_bunch.sql', '072_bunch_place_projection.sql']) {
      for (const st of statements(readFileSync(resolve('supabase/migrations', f), 'utf8'))) {
        if (/^\s*(select|with)\b/i.test(st.replace(/--.*$/gm, '').trim())) continue   // the paste-back checks
        await sql.unsafe(st)
      }
    }
    await sql.unsafe(`select set_config('request.jwt.claim.sub', '${USER}', false)`)

    const lot = (id: string, ranch: string, klass: string, name: string, head: number, anchor: string) => sql.unsafe(`
      insert into public.herd_lots (id, ranch_id, class, name, head_count, created_by, updated_by) values ('${id}', '${ranch}', '${klass}', '${name}', ${head}, '${USER}', '${USER}');
      insert into public.events (id, user_id, ranch_id, type, ts, payload, schema_version) values (gen_random_uuid(), '${USER}', '${ranch}', 'head_count_set', '${anchor}', '${JSON.stringify({ source: 'manual', lot_id: id, head_before: 0, head_after: head, reason: 'created' })}'::jsonb, 1);`)
    const reset = async (anchor = day('2027-01-15'), heavies = 612) => {
      await sql.unsafe(`delete from public.events`)
      await sql.unsafe(`delete from public.herd_lots`)
      await lot(HEAVIES, RANCH, 'cows', 'Heavies', heavies, anchor)
      await lot(NORTH, RANCH, 'pairs', 'North pairs', 0, anchor)
      await lot(SOUTH, RANCH, 'pairs', 'South pairs', 30, anchor)
      await lot(THEIRS, OTHER_RANCH, 'pairs', 'Their pairs', 50, anchor)
    }
    const heads = async () => {
      const rows = await sql.unsafe(`select id, head_count from public.herd_lots`) as unknown as { id: string; head_count: number }[]
      const of = (id: string) => Number(rows.find(r => r.id === id)?.head_count)
      return { heavies: of(HEAVIES), north: of(NORTH), south: of(SOUTH), theirs: of(THEIRS) }
    }
    const both = async () => { const h = await heads(); return `Heavies ${h.heavies} · North pairs ${h.north}` }
    const bunches = async () => {
      const rows = await sql.unsafe(`select id, name, class from public.herd_lots`) as unknown as { id: string; name: string; class: string }[]
      const by = new Map(rows.map(r => [r.id, r]))
      return (id: string) => by.get(id) ?? null
    }
    const standing = async (): Promise<Ev[]> => await sql.unsafe(`select id, ts, type, payload from public.events where deleted_at is null and voided_at is null and superseded_by is null order by ts`) as unknown as Ev[]
    const moves = async (): Promise<Move[]> => { const b = await bunches(); return (await standing()).map(e => moveOf({ ...e, ts: new Date(e.ts).toISOString() }, b)).filter((m): m is Move => m !== null) }
    const since = async () => { const t = pairedOut(await moves(), HEAVIES, NOW); return t ? sinceLine(t, 'Heavies', NOW) : 'no pair-out this year' }
    // The request is the one the sheet builds — joinBody — sent the way the route sends it.
    const send = async (from: { id: string; head: number }, to: string, head: number, ts: string, opts: { event?: string; expected?: number | null } = {}): Promise<Answer & { id: string }> => {
      const id = opts.event ?? crypto.randomUUID()
      const body = joinBody({ id, source: { id: from.id, class: 'cows', head_count: from.head }, head, to: { id: to, class: 'pairs', head_count: 0 }, ts })
      const expected = opts.expected === null ? 'null' : String(opts.expected ?? body.expected_head)
      const rows = await sql.unsafe(
        `select public.record_group_action('${id}'::uuid, '${ts}'::timestamptz, '${body.action}', '${body.source_lot_id}'::uuid, ${expected}::integer, ${body.counted}, ${body.stay}, '${JSON.stringify(body.results).replace(/'/g, "''")}'::jsonb, null, '{}'::jsonb) as r`)
      return { ...(rows[0] as unknown as { r: Answer }).r, id }
    }
    const receiptOf = async (id: string) => { const m = (await moves()).find(x => x.id === id)!; return joinReceipt(m, pairedOut(await moves(), m.fromId, NOW), NOW) }

    console.log('── the order\'s table: Heavies (Cows) 612, North pairs (Pairs) 0, read Mar 1–3 ──')
    await reset()
    const a = await send({ id: HEAVIES, head: 612 }, NORTH, 12, day('2027-03-01'))
    check('Mar 1 pair out 12 to North pairs', 'Heavies 600 · North pairs 12 · 12 paired out of Heavies since Mar 1.', `${await both()} · ${await since()}`)
    check('  its receipt, three lines', '12 pairs out to North pairs. | 600 left in Heavies. North pairs is now 12. | 12 paired out of Heavies since Mar 1.', (await receiptOf(a.id)).join(' | '))
    const p = a.payload ?? {}, r0 = ((p.results as Record<string, unknown>[] | undefined) ?? [])[0] ?? {}
    check('  the record carries both bunches, before and after', 'source 612 → 600 · destination 0 → 12 · not a new bunch', `source ${p.source_head_before} → ${p.source_head_after} · destination ${r0.head_before} → ${r0.head_after} · ${r0.created === false ? 'not a new bunch' : 'NEW BUNCH'}`)
    check('  the record\'s one line', 'Paired out · 12 pairs · Heavies → North pairs · 600 left', joinLine((await moves())[0]))

    const b = await send({ id: HEAVIES, head: 600 }, NORTH, 9, day('2027-03-02'))
    check('Mar 2 pair out 9', 'Heavies 591 · North pairs 21 · 21 paired out of Heavies since Mar 1.', `${await both()} · ${await since()}`)
    check('  the card and Today', 'Calving: 21 paired out since Mar 1 · 591 left. | Heavies · 591 left', `${calvingLine(pairedOut(await moves(), HEAVIES, NOW)!, (await heads()).heavies, NOW)} | ${calvingRowWords('Heavies', (await heads()).heavies)}`)

    await sql.unsafe(`update public.events set deleted_at = now(), deleted_by = '${USER}' where id = '${b.id}'`)
    check('delete the Mar 2 pair-out', 'Heavies 600 · North pairs 12 · 12 paired out of Heavies since Mar 1.', `${await both()} · ${await since()}`)
    await sql.unsafe(`update public.events set deleted_at = null, deleted_by = null where id = '${b.id}'`)
    check('  Undo of that delete puts both back where the pair-out left them', 'Heavies 591 · North pairs 21', await both())
    await sql.unsafe(`update public.events set deleted_at = now(), deleted_by = '${USER}' where id = '${b.id}'`)

    const many = await send({ id: HEAVIES, head: 600 }, NORTH, 700, day('2027-03-02'))
    check('pair out 700', '700 head cannot leave a bunch of 600. · Heavies 600 · North pairs 12', `${many.ok ? 'SAVED' : many.message} · ${await both()}`)
    check('  the sheet says the same words before it is sent', '700 head cannot leave a bunch of 600.', String(splitRefusal(700, 600)))
    const zero = await send({ id: HEAVIES, head: 600 }, NORTH, 0, day('2027-03-02'))
    check('pair out 0', 'refused · Heavies 600 · North pairs 12', `${zero.ok ? 'SAVED' : 'refused'} · ${await both()}`)
    check('  and the sheet refuses it in the database\'s words', String(zero.message), String(splitRefusal(0, 600)))

    const twice = crypto.randomUUID()
    await reset()
    await send({ id: HEAVIES, head: 612 }, NORTH, 12, day('2027-03-01'))
    const t1 = await send({ id: HEAVIES, head: 600 }, NORTH, 9, day('2027-03-02'), { event: twice })
    const t2 = await send({ id: HEAVIES, head: 600 }, NORTH, 9, day('2027-03-02'), { event: twice })
    const workings = Number(((await sql.unsafe(`select count(*) as n from public.events where id = '${twice}'`))[0] as unknown as { n: string }).n)
    check('the same pair-out sent twice', 'one working · second answered as the same record · Heavies 591 · North pairs 21', `${workings === 1 ? 'one working' : `${workings} workings`} · ${t1.ok && t2.ok && t2.duplicate === true ? 'second answered as the same record' : `second ${t2.reason ?? 'saved again'}`} · ${await both()}`)
    await sql.unsafe(`update public.events set deleted_at = now() where id = '${twice}'`)

    // Mar 3: a count of Heavies. A pair-out is not a count and is not in the trail.
    await sql.unsafe(`insert into public.events (id, user_id, ranch_id, type, ts, payload, schema_version) values (gen_random_uuid(), '${USER}', '${RANCH}', 'cattle_counted', '${day('2027-03-03')}', '${JSON.stringify({ source: 'manual', herd_lot_id: HEAVIES, counted: 598, expected: 600 })}'::jsonb, 1)`)
    const entries = (await standing()).map(e => entryOf({ ...e, ts: new Date(e.ts).toISOString() })).filter((e): e is CountEntry => e !== null)
    check('Mar 3 count Heavies 598', '2 short of 600. · the trail holds counts only: Last counts: 598 on Mar 3 · Heavies still 600', `${countVerdict(598, (await heads()).heavies)} · the trail holds counts only: ${trailLine(trailOf(entries, HEAVIES), NOW)} · Heavies still ${(await heads()).heavies}`)

    const c = await send({ id: NORTH, head: 12 }, SOUTH, 5, day('2027-03-03'))
    const cm = (await moves()).find(m => m.id === c.id)
    check('Mar 3 move 5 from North pairs to South pairs (holding 30)', 'North pairs 7 · South pairs 35 · Moved to a bunch', `North pairs ${(await heads()).north} · South pairs ${(await heads()).south} · ${cm ? JOIN_KIND_WORDS[cm.kind] : 'NOT A MOVE'}`)
    check('  its receipt, two lines', '5 head from North pairs to South pairs. | 7 left in North pairs. South pairs is now 35.', cm ? joinReceipt(cm, null, NOW).join(' | ') : '')
    check('  its one line', 'Moved to a bunch · 5 head · North pairs → South pairs · 7 left', cm ? joinLine(cm) : '')

    await reset(day('2026-01-15'))
    await send({ id: HEAVIES, head: 612 }, NORTH, 30, day('2026-03-10'))
    await send({ id: HEAVIES, head: 582 }, NORTH, 12, day('2027-03-01'))
    check('a pair-out from last calendar year is not in "paired out since"', '12 paired out of Heavies since Mar 1.', await since())

    await reset(day('2027-01-15'), 600)
    const last = await send({ id: HEAVIES, head: 600 }, NORTH, 600, day('2027-03-03'))
    const still = Number(((await sql.unsafe(`select count(*) as n from public.herd_lots where id = '${HEAVIES}' and deleted_at is null and retired_at is null`))[0] as unknown as { n: string }).n)
    check('pair out the last 600', 'None left in Heavies. · the bunch still exists at 0', `${leftLine((await heads()).heavies, 'Heavies')} · ${still === 1 ? 'the bunch still exists' : 'THE BUNCH IS GONE'} at ${(await heads()).heavies}`)
    check('  its receipt', '600 pairs out to North pairs. | None left in Heavies. North pairs is now 600. | 600 paired out of Heavies since Mar 3.', (await receiptOf(last.id)).join(' | '))

    await reset(day('2027-01-15'), 600)
    const phone1 = await send({ id: HEAVIES, head: 600 }, NORTH, 12, day('2027-03-01'))
    const phone2 = await send({ id: HEAVIES, head: 600 }, NORTH, 9, day('2027-03-01'))
    check('two phones pair out of Heavies at once from the same head', 'one lands · the other is refused as data and says so · Heavies 588 · North pairs 12',
      `${phone1.ok ? 'one lands' : 'FIRST REFUSED'} · ${phone2.ok === false && phone2.reason === 'stale' && !!phone2.message ? 'the other is refused as data and says so' : `second ${phone2.ok ? 'SAVED' : phone2.reason}`} · ${await both()}`)
    check('  what the second phone is told', 'That bunch now reads 588 head, not 600 — someone else changed it. Check theirs, then record yours again.', String(phone2.message))

    // ── Block 75, Part 0: PK's rulings on Block 72 ──
    console.log('\n── the kind stays on the record · heifers pair out · a move dated behind a head count ──')
    await reset()
    const kept = await send({ id: HEAVIES, head: 612 }, NORTH, 12, day('2027-03-01'))
    // The one update the route makes after the working lands (lib/cattle/join-reads keepJoinKind), with its own triggers live.
    await sql.unsafe(`update public.events set payload = payload || '{"join_kind":"pair_out"}'::jsonb where id = '${kept.id}'`)
    check('writing the kind on the record moves no head', 'Heavies 600 · North pairs 12', await both())
    const old = await send({ id: HEAVIES, head: 600 }, NORTH, 9, day('2027-03-02'))
    await sql.unsafe(`update public.herd_lots set class = 'old_cows' where id = '${HEAVIES}'`)
    const kinds = async () => (await moves()).map(m => `${m.head}: ${JOIN_KIND_WORDS[m.kind]}`).join(' · ')
    check('Heavies made Old cows later: the record that carries its kind still says Paired out; an older one with none reads from the classes', '12: Paired out · 9: Moved to a bunch', await kinds())
    await sql.unsafe(`update public.events set deleted_at = now() where id = '${old.id}'`)

    await reset()
    await sql.unsafe(`update public.herd_lots set class = 'heifers' where id = '${HEAVIES}'`)
    const heif = await send({ id: HEAVIES, head: 612 }, NORTH, 12, day('2027-03-01'))
    check('heifers into pairs is a pair-out, and is in the year\'s tally', '12 pairs out to North pairs. | 600 left in Heavies. North pairs is now 12. | 12 paired out of Heavies since Mar 1.', (await receiptOf(heif.id)).join(' | '))
    await sql.unsafe(`update public.herd_lots set class = 'old_cows' where id = '${HEAVIES}'`)
    check('old cows into pairs is not', '12: Moved to a bunch', await kinds())

    // Heavies was counted on Mar 5; a pair-out is then recorded for Mar 1. The count already took it in.
    await reset(day('2027-01-15'), 612)
    await sql.unsafe(`insert into public.events (id, user_id, ranch_id, type, ts, payload, schema_version) values (gen_random_uuid(), '${USER}', '${RANCH}', 'head_count_set', '${day('2027-03-02')}', '${JSON.stringify({ source: 'manual', lot_id: HEAVIES, head_before: 612, head_after: 600, reason: 'count' })}', 1)`)
    const late = await send({ id: HEAVIES, head: 600 }, NORTH, 12, day('2027-03-01'))
    const lm = (await moves()).find(m => m.id === late.id)!
    check('a pair-out dated before Heavies\' latest count takes no head off it, and the receipt says so and claims no number for it',
      'Heavies 600 · North pairs 12 | 12 pairs out to North pairs. | The move is on the record. The head of Heavies was set by the count on Mar 2. North pairs is now 12. | 12 paired out of Heavies since Mar 1.',
      `${await both()} | ${joinReceipt(lm, pairedOut(await moves(), HEAVIES, NOW), NOW, { from: day('2027-03-02'), to: null }).join(' | ')}`)

    console.log('\n── what it refuses, and that nothing moves when it does ──')
    await reset()
    const cross = await send({ id: HEAVIES, head: 612 }, THEIRS, 12, day('2027-03-01'))
    check('a destination on another ranch', 'refused: That destination bunch is not on your ranch. · Heavies 612 · theirs 50', `${cross.ok ? 'SAVED' : `refused: ${cross.message}`} · Heavies ${(await heads()).heavies} · theirs ${(await heads()).theirs}`)
    await sql.unsafe(`insert into public.herd_lots (id, ranch_id, class, name, head_count, created_by, updated_by, deleted_at) values ('${GONE}', '${RANCH}', 'pairs', 'Deleted pairs', 40, '${USER}', '${USER}', now())`)
    const gone = await send({ id: HEAVIES, head: 612 }, GONE, 12, day('2027-03-01'))
    check('a destination that was deleted', 'refused: That destination bunch is not on your ranch. · Heavies 612', `${gone.ok ? 'SAVED' : `refused: ${gone.message}`} · Heavies ${(await heads()).heavies}`)
    const self = await send({ id: HEAVIES, head: 612 }, HEAVIES, 12, day('2027-03-01'))
    check('a bunch joining itself', 'refused · Heavies 612', `${self.ok ? 'SAVED' : 'refused'} · Heavies ${(await heads()).heavies}`)

    console.log('\n── with no signal: what the phone is still holding ──')
    const body = (from: string, to: string, head: number) => joinBody({ id: crypto.randomUUID(), source: { id: from, class: 'cows', head_count: 600 }, head, to: { id: to, class: 'pairs', head_count: 0 } })
    const held = heldHeads([
      { state: 'queued', body: body(HEAVIES, NORTH, 12) },
      { state: 'local', body: body(HEAVIES, NORTH, 9) },
      { state: 'failed', body: body(HEAVIES, NORTH, 100) },
      { state: 'synced', body: body(HEAVIES, NORTH, 50), syncedAt: 1 },
      { state: 'synced', body: body(NORTH, SOUTH, 5), syncedAt: 9 },
      { state: 'queued', body: { type: 'group_action', action: 'split', source_lot_id: HEAVIES, results: [{ lot_id: null, name: 'Off', class: 'cows', head: 40 }] } },
    ], i => (i.syncedAt ?? 0) > 5)
    check('two waiting, one refused, one the list already has, one it has not, and a plain split', 'Heavies -21 · North pairs +16 · South pairs +5', `Heavies ${held.get(HEAVIES)} · North pairs +${held.get(NORTH)} · South pairs +${held.get(SOUTH)}`)
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {})
    await pg.stop().catch(() => {})
    rmSync(DIR, { recursive: true, force: true })
  }
  console.log(`\n${failures ? `${failures} FAILURE(S)` : 'all clear'}  —  ${suiteIdentity()}`)
  process.exit(failures ? 1 : 0)
}

main().catch(e => { console.error('harness crashed:', e instanceof Error ? e.message : e); rmSync(DIR, { recursive: true, force: true }); process.exit(2) })
