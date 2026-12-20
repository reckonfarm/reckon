// ─── Block 68 harness — the count trail and the calf tally, in their words ───
//
// PK's table, run. One bunch, "North pairs", holding 215, and a record built up
// the way a summer builds it: three counts, a head count that was only SET, a
// short count, a count again, a branding tally, a preconditioning tally. Every
// line a person would read is made by lib/cattle/counts.ts — the same functions
// the sheet, the receipt, the bunch's card, the record and the copy call — and
// held here against the order's own words, written out below and not borrowed
// from the app.
//
// The record is raw `events` rows, read through entryOf, so "a head count that
// was only SET is not in the trail" is tested on the kind of row, not assumed.
//
// What this file cannot prove: that the bunch still holds 215 after a tally.
// The head is the database's projection and is not arithmetic TypeScript owns;
// that is proved against the database in rls-test ("68: …") and read as painted
// in the fast tier. What it CAN prove is the half that lives here: a tally's
// payload has nowhere to carry an instruction to change a head count.
//
//   npx tsx scripts/counts-harness.ts
//
// Self-checking, nonzero exit on any failure. Reads and writes nothing.

import {
  calvesAtSideLine, comesUpDifferent, countReceipt, countsRow, entryOf, latestTallyThisYear, tallyActivityLine,
  tallyReceipt, trailLine, trailOf, type CountEntry,
} from '../lib/cattle/counts'
import { buildManualPayload, ValidationError, tallyNeeds } from '../lib/manual-log'
import { suiteIdentity } from './lib/suite-guard'

let failures = 0, passes = 0
const rows: { name: string; want: string; got: string; ok: boolean }[] = []
const check = (name: string, want: string, got: string) => {
  const ok = want === got
  rows.push({ name, want, got, ok })
  if (ok) passes++; else failures++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}\n        want  ${want}\n        got   ${got}`)
}

const LOT = '00000000-0000-4000-8000-0000000000b0'
const HELD = 215
// "Now" is fixed in the year the table happens in, so no day needs its year.
const NOW = Date.parse('2026-12-20T19:00:00Z')
// Noon on the ranch (Mountain time) on a day of 2026 — a later `hour` is later the same day.
const at = (monthDay: string, hour = 12, year = 2026) => new Date(`${year}-${monthDay}T${String(hour + 6).padStart(2, '0')}:00:00Z`).toISOString()

type Row = { id: string; type: string; ts: string; payload: Record<string, unknown> }
const record: Row[] = []
const standing = (): CountEntry[] => record.map(entryOf).filter((e): e is CountEntry => e !== null)
let seq = 0
const count = (ts: string, counted: number): CountEntry => {
  const row = { id: `c${++seq}`, type: 'cattle_counted', ts, payload: { source: 'manual', herd_lot_id: LOT, counted, expected: HELD } }
  record.push(row)
  return entryOf(row)!
}
const tally = (ts: string, working: string, cows: number | null, heifers: number, steers: number, into: Row[] = record, held = HELD): CountEntry => {
  const row = { id: `t${++seq}`, type: 'calves_counted', ts, payload: { source: 'manual', herd_lot_id: LOT, working, cows, heifer_calves: heifers, steer_calves: steers, expected: held } }
  into.push(row)
  return entryOf(row)!
}
const say = (lines: string[]) => lines.join(' | ')
const choices = (e: CountEntry) => (comesUpDifferent(e.counted, e.held) ? 'three choices' : 'no choices')

console.log(`\nDryline — Block 68 counts harness  (${suiteIdentity()})\n`)

// ── the summer's counts ──
count(at('05-01'), 216)
count(at('05-20'), 215)
count(at('06-03'), 215)
record.push({ id: 'set1', type: 'head_count_set', ts: at('06-10'), payload: { source: 'manual', lot_id: LOT, head_before: 215, head_after: 214, reason: 'edit' } })

const short = count(at('06-20'), 212)
check('count 212 on Jun 20 against 215 — the receipt', '3 short of 215. | Last counts: 215 on Jun 3 · 215 on May 20 · 216 on May 1', say(countReceipt(standing(), short, NOW)))
check('… and the three choices are offered', 'three choices', choices(short))
check('a head count SET to 214 on Jun 10 is not in the trail', '215 on Jun 3 · 215 on May 20 · 216 on May 1', (trailLine(trailOf(standing(), LOT, short), NOW) ?? '').replace('Last counts: ', ''))

const again = count(at('06-20', 13), 215)
check('count again 215 the same day', '215. Same as the bunch.', say(countReceipt(standing(), again, NOW)))
check('… no trail, no choices', 'no choices', choices(again))
check('… and both counts are on the record', '212, 215', record.filter(r => r.type === 'cattle_counted' && r.ts.startsWith('2026-06-20')).map(r => r.payload.counted).join(', '))
check('the sheet, opened after that — the last three, newest first', 'Last counts: 215 on Jun 20 · 212 on Jun 20 · 215 on Jun 3', trailLine(trailOf(standing(), LOT), NOW) ?? '(no line)')

const over: CountEntry = { id: 'x-over', lotId: LOT, ts: at('06-21'), kind: 'count', counted: 217, held: HELD }
check('a count that comes up over', '2 over 215.', countReceipt(standing(), over, NOW)[0])

// ── fewer than three, and none ──
{
  const one: CountEntry[] = [{ id: 'o1', lotId: LOT, ts: at('05-01'), kind: 'count', counted: 216, held: HELD }]
  const me: CountEntry = { id: 'o2', lotId: LOT, ts: at('06-20'), kind: 'count', counted: 212, held: HELD }
  check('one earlier count only — the trail shows one', '3 short of 215. | Last counts: 216 on May 1', say(countReceipt(one, me, NOW)))
  check('no earlier count — no trail line on the receipt', '3 short of 215.', say(countReceipt([], me, NOW)))
  check('no earlier count — no trail line on the sheet', '(no line)', trailLine(trailOf([], LOT), NOW) ?? '(no line)')
  const other: CountEntry[] = [{ id: 'z1', lotId: 'another-bunch', ts: at('06-01'), kind: 'count', counted: 80, held: 80 }]
  check('another bunch\'s counts are not in this bunch\'s trail', '(no line)', trailLine(trailOf(other, LOT), NOW) ?? '(no line)')
}

// ── the calf tally ──
const branding = tally(at('05-20', 14), 'branding', 215, 104, 108)
check('tally, branding May 20: cows 215, heifers 104, steers 108', '212 calves: 104 heifers, 108 steers. | On 215 cows. 3 cows without a calf at side.', say(tallyReceipt(standing(), branding, NOW)))
check('… cows are what the bunch holds: no short or over receipt', 'no choices', choices(branding))

const precon = tally(at('10-05'), 'preconditioning', 214, 103, 106)
check('tally, preconditioning Oct 5: cows 214, heifers 103, steers 106',
  '209 calves: 103 heifers, 106 steers. | On 214 cows. 5 cows without a calf at side. | Branding was 212. 3 fewer since branding. | 1 short of 215. | Last counts: 215 on Jun 20 · 212 on Jun 20 · 215 on Jun 3',
  say(tallyReceipt(standing(), precon, NOW)))
check('… cows 214 against 215: the three choices follow', 'three choices', choices(precon))

{
  const blank = tally(at('10-06'), 'other', null, 104, 108, [])
  check('tally with cows blank on a bunch holding 215', '212 calves: 104 heifers, 108 steers. | On 215 cows. 3 cows without a calf at side.', say(tallyReceipt([], blank, NOW)))
  check('… cows blank: no short or over receipt', 'no choices', choices(blank))
  const more = tally(at('10-06'), 'branding', 212, 110, 104, [], 212)
  check('heifers 110, steers 104 on 212 cows', '214 calves: 110 heifers, 104 steers. | On 212 cows. 2 more calves than cows.', say(tallyReceipt([], more, NOW)))
  const even = tally(at('10-06'), 'branding', 212, 104, 108, [], 212)
  check('a calf for every cow', '212 calves: 104 heifers, 108 steers. | On 212 cows. A calf for every cow.', say(tallyReceipt([], even, NOW)))
}
{
  const same = tally(at('10-20'), 'other', 215, 103, 106, [])
  check('same as the earlier tally', 'Same as preconditioning.', tallyReceipt(standing(), same, NOW)[2].replace(/^Preconditioning was 209\. /, ''))
  const up = tally(at('10-21'), 'other', 215, 105, 106, [])
  check('more than the earlier tally', 'Preconditioning was 209. 2 more than preconditioning.', tallyReceipt(standing(), up, NOW)[2])
  const afterOther: Row[] = []
  const earlier = tally(at('09-03'), 'other', 215, 104, 108, afterOther)
  const later = tally(at('10-05'), 'preconditioning', 215, 103, 106, [])
  check('an earlier tally that was "Other" is named by its working and day', 'The Sep 3 working was 212. 3 fewer since the Sep 3 working.', tallyReceipt([earlier], later, NOW)[2])
  check('… and its line on the bunch', 'Calves at side: 212 (104 heifers, 108 steers), from a working on Sep 3.', calvesAtSideLine(earlier, NOW))
}
{
  const lastYear: Row[] = []
  const old = tally(at('10-05', 12, 2025), 'preconditioning', 215, 110, 100, lastYear)
  const fresh = tally(at('05-20'), 'branding', 215, 104, 108, [])
  check('a tally from last calendar year is not compared', '212 calves: 104 heifers, 108 steers. | On 215 cows. 3 cows without a calf at side.', say(tallyReceipt([old], fresh, NOW)))
  check('… and gives the bunch no "Calves at side" line this year', '(no line)', latestTallyThisYear([old], LOT, NOW) ? 'a line' : '(no line)')
}

// ── the lines a list reads ──
const latest = latestTallyThisYear(standing(), LOT, NOW)
check('the bunch\'s line shows the latest tally only', 'Calves at side: 209 (103 heifers, 106 steers), from preconditioning on Oct 5.', latest ? calvesAtSideLine(latest, NOW) : '(no line)')
check('a row of Counts — a short count', 'Jun 20 · 212 counted · 3 short of 215 · Haley · North pasture', countsRow({ ...short, who: 'Haley', place: 'North pasture' }, NOW))
check('a row of Counts — a calf tally, in its own words', 'May 20 · Branding · 212 calves (104 heifers, 108 steers) on 215 cows · Haley · North pasture', countsRow({ ...branding, who: 'Haley', place: 'North pasture' }, NOW))
check('the record\'s line', 'Calves counted · Branding · North pairs · 212 calves (104 heifers, 108 steers) on 215 cows',
  tallyActivityLine({ working: 'branding', cows: 215, heifer_calves: 104, steer_calves: 108, expected: 215 }, 'North pairs'))
check('a count from another year carries its year', 'Last counts: 215 on Jun 3, 2026', trailLine([{ id: 'y', lotId: LOT, ts: at('06-03'), kind: 'count', counted: 215, held: 215 }], Date.parse('2027-02-01T19:00:00Z')) ?? '')

// ── never these words ──
{
  const everything = rows.map(r => r.got).join(' ')
  const banned = ['error', 'wrong', 'missing', 'lost'].filter(w => new RegExp(`\\b${w}\\b`, 'i').test(everything))
  check('never "error", "wrong", "missing" or "lost" in any line above', '(none)', banned.length ? banned.join(', ') : '(none)')
}

// ── a blank is not a zero; a tally cannot carry a head count ──
const refusal = (body: Record<string, unknown>): string => { try { buildManualPayload('calves_counted', body); return '(taken)' } catch (e) { return e instanceof ValidationError ? e.message : String(e) } }
const good = { herd_lot_id: LOT, working: 'branding', cows: 215, heifer_calves: 104, steer_calves: 0 }
check('a blank heifer count is refused, in words that say what to type', tallyNeeds('heifer'), refusal({ ...good, heifer_calves: undefined }))
check('a blank steer count is refused the same way', 'Type the steer calves. Type 0 if there were none.', refusal({ ...good, steer_calves: '' }))
check('a typed 0 is taken', '(taken)', refusal(good))
check('cows may be left blank', '(taken)', refusal({ ...good, cows: null }))
{
  const p = buildManualPayload('calves_counted', { ...good, set_head: true, head: 212, head_count: 212, counted: 212 }) as unknown as Record<string, unknown>
  const carried = ['set_head', 'head', 'head_count', 'counted'].filter(k => k in p)
  check('a tally\'s payload has nowhere to carry a head count (asked to, it drops every one)', '(none)', carried.length ? carried.join(', ') : '(none)')
}

console.log('\nGAP   after every tally the bunch still holds 215 — the head is the database\'s projection, not arithmetic this file owns; proved against the database in rls-test ("68: a calf tally leaves the bunch\'s head where it was") and read as painted in the fast tier (ONLY=68)')
console.log(`\n${passes} PASS · ${failures} FAIL · 1 GAP${failures ? '  — BLOCKED' : ''}  —  ${suiteIdentity()}\n`)
process.exit(failures ? 1 : 0)
