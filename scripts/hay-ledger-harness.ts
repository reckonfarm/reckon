// ─── Hay ledger harness — the correction rule, locked without a database ───────
//
//   npx tsx scripts/hay-ledger-harness.ts        (nonzero exit on any failure)
//
// The rule Block 5B calls out, the one a rancher catches in December: a
// correction dated BEFORE a physical count must not shift that count's
// consumption; a correction dated AFTER it must. The database side (054) is
// proven by execution in scripts/migrate-local.ts; the READ side is the
// effective-ledger filter (lib/ledger-effective) feeding summarizeHay, which
// is pure — so the arithmetic is locked here over the entries a reader would
// receive after the filter: the superseded line gone, its replacement present,
// a void gone. Cutoffs are ranch days (America/Denver), never UTC.

import { MAX_RUNOUT_DAYS, MIN_WINDOW_FEED_DAYS, NOT_ENOUGH_FEEDING, RATE_LOOKBACK_DAYS, recentFeeding, sinceCount, summarizeHay, type HayEntry } from '../lib/hay/queries'
import { explainOnHand, hayNumber, howLongWithheld, seasonFeed, usualRateWords } from '../lib/hay/explain'
import { LATE_DAYS, addDays, daysBetween, planToTurnout, worstStretch } from '../lib/hay/plan'
import { NO_USUAL, USUAL_ASK_DAYS, USUAL_STOP_DAYS, readUsual, usualAsk, type UsualInput, type UsualLot, type UsualOk, type UsualRow } from '../lib/hay/usual'
import { MORE_THAN_A_YEAR, firstMinute, phoneDay } from '../lib/hay/first-minute'

let failures = 0
function check(name: string, pass: boolean, detail: string) {
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name} — ${detail}`)
  if (!pass) failures++
}

const NOW = new Date('2026-09-07T20:00:00Z').getTime()   // 2:00 PM MDT, Sep 7
const fed = (id: string, ts: string, bales: number, extra: Partial<HayEntry> = {}): HayEntry => ({ id, type: 'hay_fed', ts, bales, place_id: null, herd_lot_id: null, as_of: null, ...extra })
const count = (id: string, asOf: string, ts: string, bales: number): HayEntry => ({ id, type: 'hay_inventory', ts, bales, place_id: null, herd_lot_id: null, as_of: asOf })

// The stack: counted 40 on Sep 1 (ranch day). One feeding before it (Aug 30,
// 6 bales), one after it (Sep 3, 6 bales). Kiehl Ranch's shape (1 before / 8
// after) and Test Ranch's (21 before / 3 after) are the same rule at scale.
const BASE = [count('c', '2026-09-01', '2026-09-01T18:00:00Z', 40), fed('f1', '2026-08-30T18:00:00Z', 6), fed('f2', '2026-09-03T18:00:00Z', 6)]
const onHand = (entries: HayEntry[]) => summarizeHay(entries, NOW).onHand!.bales
const fedSince = (entries: HayEntry[]) => summarizeHay(entries, NOW).onHand!.fedSince

{
  const base = onHand(BASE)
  check('baseline: 40 counted Sep 1, 6 fed after → 34 on hand; the Aug 30 feeding is before the count', base === 34 && fedSince(BASE).entries === 1, `on hand ${base}, fed since ${fedSince(BASE).bales} (${fedSince(BASE).entries} line)`)

  // Correct the PRE-count feeding 6 → 4: the reader receives the correction in place of the original.
  const preCorrected = [BASE[0], fed('f1c', '2026-08-30T18:00:00Z', 4), BASE[2]]
  check('correct a feeding BEFORE the count (6 → 4): on hand does not move — pre-count consumption stays before the count', onHand(preCorrected) === 34, `on hand ${onHand(preCorrected)}`)

  // Correct the POST-count feeding 6 → 4: on hand adjusts by the difference.
  const postCorrected = [BASE[0], BASE[1], fed('f2c', '2026-09-03T18:00:00Z', 4)]
  check('correct a feeding AFTER the count (6 → 4): on hand adjusts 34 → 36', onHand(postCorrected) === 36, `on hand ${onHand(postCorrected)}`)

  // Wrong date: the post-count feeding really happened Aug 29 — before the count. It leaves the count's consumption.
  const redated = [BASE[0], BASE[1], fed('f2d', '2026-08-29T18:00:00Z', 6)]
  check('re-date the post-count feeding to before the count: on hand 34 → 40 (it no longer draws on this count)', onHand(redated) === 40, `on hand ${onHand(redated)}`)

  // A void of the post-count feeding: the reader receives neither the original nor the void row.
  const voided = [BASE[0], BASE[1]]
  check('void the post-count feeding: on hand 34 → 40, and the void row itself counts for nothing', onHand(voided) === 40, `on hand ${onHand(voided)}`)

  // A void of the pre-count feeding: nothing moves.
  const voidedPre = [BASE[0], BASE[2]]
  check('void the pre-count feeding: on hand stays 34', onHand(voidedPre) === 34, `on hand ${onHand(voidedPre)}`)

  // Never applied twice: if a reader ever handed both the original and its correction over, the number would be wrong — the filter is the guard, and this is what "wrong" looks like.
  const doubled = [...BASE, fed('f2c', '2026-09-03T18:00:00Z', 4)]
  check('sanity: original + correction together would read 30 — which is why the effective filter is the only read', onHand(doubled) === 30, `on hand ${onHand(doubled)}`)
}

{
  // Ranch-day cutoffs. The count is "as of Sep 1" (a ranch day). A feeding at
  // 11:30 PM MDT on Sep 1 is Sep 2 in UTC — it is ON the count day on the
  // ranch, so it counts as fed since. A feeding at 12:30 AM UTC on Sep 1 is
  // 6:30 PM MDT on Aug 31 — before the count on the ranch, so it does not.
  const lateOnCountDay = [count('c', '2026-09-01', '2026-09-01T18:00:00Z', 40), fed('x', '2026-09-02T05:30:00Z', 6)]
  check('ranch day, not UTC: 11:30 PM MDT on the count day (Sep 2 UTC) is fed since the count → 34', onHand(lateOnCountDay) === 34, `on hand ${onHand(lateOnCountDay)}`)
  const eveningBefore = [count('c', '2026-09-01', '2026-09-01T18:00:00Z', 40), fed('y', '2026-09-01T00:30:00Z', 6)]
  check('ranch day, not UTC: 12:30 AM UTC Sep 1 (6:30 PM MDT Aug 31) is before the count → 40', onHand(eveningBefore) === 40, `on hand ${onHand(eveningBefore)}`)
  // CHANGED, Block 58: this count was logged at noon for its own day, so it is
  // the hay at noon. A feeding re-dated to 12:30 AM that day happened BEFORE
  // the count and no longer draws on it (was 34). The same feeding against a
  // count logged LATER for Sep 1 (back-dated — no clock time) still does.
  const redatedAcross = [count('c', '2026-09-01', '2026-09-01T18:00:00Z', 40), fed('yc', '2026-09-01T06:30:00Z', 6)]   // 12:30 AM MDT Sep 1 — on the count day, before the noon count
  check('re-dated correction, count logged for its own day: 12:30 AM on the count day is before the noon count → 40', onHand(redatedAcross) === 40, `on hand ${onHand(redatedAcross)}`)
  const redatedBackdated = [count('c', '2026-09-01', '2026-09-03T18:00:00Z', 40), fed('yc', '2026-09-01T06:30:00Z', 6)]
  check('re-dated correction, count logged later FOR Sep 1: lands by ranch day, 12:30 AM on that day counts → 34', onHand(redatedBackdated) === 34, `on hand ${onHand(redatedBackdated)}`)
}

{
  // An intervening count: feeding corrected to land between two counts must draw on the count it follows, not the later one.
  const two = [count('c1', '2026-08-20', '2026-08-20T18:00:00Z', 50), fed('a', '2026-08-25T18:00:00Z', 6), count('c2', '2026-09-01', '2026-09-01T18:00:00Z', 40), fed('b', '2026-09-03T18:00:00Z', 6)]
  check('two counts: the later count is the baseline; the Aug 25 feeding sits before it → 34', onHand(two) === 34 && summarizeHay(two, NOW).onHand!.baseline.asOf === '2026-09-01', `on hand ${onHand(two)}, baseline ${summarizeHay(two, NOW).onHand!.baseline.asOf}`)
  const movedPast = [two[0], fed('ac', '2026-09-02T18:00:00Z', 6), two[2], two[3]]   // the Aug 25 feeding corrected to Sep 2 — now after the later count
  check('a correction that moves a feeding past the intervening count draws on that count → 28', onHand(movedPast) === 28, `on hand ${onHand(movedPast)}`)
}

{
  // ── Block 9: the window is the count, not the calendar ──────────────────────
  // A winter operation, read on Jan 5. The count is a November one; the
  // feeding runs straight through the New Year. Every hay call site used to
  // floor the read at January 1, which kept the November count anchoring the
  // arithmetic while the November and December feeding it was supposed to be
  // reduced by disappeared. This is that ledger, both ways.
  const JAN5 = new Date('2027-01-05T18:00:00Z').getTime()
  const nov = count('c', '2026-11-15', '2026-11-15T18:00:00Z', 400)
  const winter = ['2026-11-20', '2026-11-27', '2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25', '2026-12-30'].map(d => fed(d, `${d}T18:00:00Z`, 14))
  const january = ['2027-01-02', '2027-01-04'].map(d => fed(d, `${d}T18:00:00Z`, 5))
  const whole = summarizeHay(sinceCount([nov, ...winter, ...january]), JAN5)
  const jan1Floored = summarizeHay([nov, ...january], JAN5)   // what the old floor handed it
  check('the window is the count: a November count reads its own winter — 400 − 108 = 292 on hand, 9 feeding days',
    whole.onHand!.bales === 292 && whole.fed!.days === 9,
    `on hand ${whole.onHand!.bales} · fed ${whole.fed!.bales} on ${whole.fed!.days} days`)
  // CHANGED, Block 58: the gate is feeding on 5 of the last 14 days, not 7
  // days overall. This winter fed on 4 of the 14 ending Jan 5 (Dec 25, Dec 30,
  // Jan 2, Jan 4), so it now gets the one line; one more feeding day in the
  // window (Dec 28) and the date is back — still across New Year.
  check('weekly feeding is 4 of the last 14 days — the one line, no date (was a date under the 7-days-overall gate)',
    whole.runOut.withheld === 'not_enough_feeding', `runOut ${whole.runOut.date ?? whole.runOut.withheld}`)
  const fifth = summarizeHay(sinceCount([nov, ...winter, ...january, fed('2026-12-28', '2026-12-28T18:00:00Z', 14)]), JAN5)
  check('and with a fifth feeding day in the window the run-out date survives New Year — the calendar re-arms nothing',
    !!fifth.runOut.date && fifth.onHand!.bales === 278 && fifth.runOut.date! > '2027-01-05', `on hand ${fifth.onHand!.bales} · runOut ${fifth.runOut.date ?? fifth.runOut.withheld}`)
  check('the January-1 floor is what wrong looks like: 98 bales of Nov–Dec feeding gone, on hand overstated, the date withheld',
    jan1Floored.onHand!.bales === 390 && jan1Floored.runOut.withheld === 'not_enough_feeding',
    `on hand ${jan1Floored.onHand!.bales} (overstated by ${jan1Floored.onHand!.bales - whole.onHand!.bales}) · runOut ${jan1Floored.runOut.date ?? jan1Floored.runOut.withheld}`)

  // The cut itself: everything before the count goes, the count never does —
  // including a count logged for a day earlier than its own timestamp.
  const older = count('old', '2026-10-01', '2026-10-01T18:00:00Z', 900)
  const before = fed('pre', '2026-11-01T18:00:00Z', 20)
  const cut = sinceCount([older, before, nov, ...january])
  check('the cut keeps every count and drops only work recorded before the anchor',
    cut.length === 4 && cut.filter(e => e.type === 'hay_inventory').length === 2 && !cut.some(e => e.id === 'pre'),
    `${cut.length} of 5 kept · counts ${cut.filter(e => e.type === 'hay_inventory').length} · pre-count feeding dropped ${!cut.some(e => e.id === 'pre')}`)
  check('with no count at all there is nothing to anchor to, and nothing is cut',
    sinceCount([before, ...january]).length === 3, `${sinceCount([before, ...january]).length} of 3 kept`)

  // The cut is a RANCH-day comparison, the same one the on-hand arithmetic
  // uses — so a feeding the equation counts is never dropped by the read.
  const lateOnCountDay = fed('late', '2026-11-16T05:30:00Z', 9)   // 10:30 PM MST Nov 15 — the count day on the ranch
  const withLate = sinceCount([nov, lateOnCountDay])
  check('a feeding at 10:30 PM on the count day is kept by the read and counted by the equation — they cannot disagree',
    withLate.length === 2 && summarizeHay(withLate, JAN5).onHand!.bales === 391,
    `kept ${withLate.length} of 2 · on hand ${summarizeHay(withLate, JAN5).onHand!.bales}`)
}

{
  // ── Block 9: will the hay reach grass? ──────────────────────────────────────
  // A winter that has actually been fed. Counted 900 on Nov 1; fed heavily
  // through a cold snap in December, lighter either side. Read on Jan 5, with
  // turnout on May 15 — 130 days out.
  const JAN5 = new Date('2027-01-05T18:00:00Z').getTime()
  const c = count('c', '2026-11-01', '2026-11-01T18:00:00Z', 900)
  const day = (d: string, n: number) => fed(d, `${d}T18:00:00Z`, n)
  const feeds: HayEntry[] = []
  // Nov: 6/day. Dec 10–23: 14/day, the cold snap. Rest of Dec + Jan: 6/day.
  for (let i = 0; i < 65; i++) {
    const d = addDays('2026-11-02', i)
    if (d > '2027-01-05') break
    feeds.push(day(d, d >= '2026-12-10' && d <= '2026-12-23' ? 14 : 6))
  }
  const ledger = [c, ...feeds]

  const worst = worstStretch(ledger, JAN5)!
  check('the worst stretch is the cold snap, not the average — 14 bales/day across Dec 10–23',
    worst.full && worst.balesPerDay === 14 && worst.from === '2026-12-10' && worst.to === '2026-12-23',
    `${worst.balesPerDay} bales/day over ${worst.days} days · ${worst.from}–${worst.to} · full ${worst.full}`)

  const onHand = summarizeHay(ledger, JAN5).onHand!
  const plan = planToTurnout({ turnout: '2027-05-15', onHand, feeding: ledger }, JAN5)
  if (plan.withheld) { check('the plan answers', false, `withheld ${plan.withheld}`) }
  else {
    // 65 fed days: 51 quiet-ish at 6 (306) + 14 cold at 14 (196) = 502 fed.
    check('planning at the worst stretch, not the recent rate — the pair share one rate and one on-hand',
      plan.rate.balesPerDay === 14 && plan.expected.days === daysBetween('2027-01-05', '2027-05-15') && plan.onHand === onHand.bales,
      `rate ${plan.rate.balesPerDay} · ${plan.expected.days} days · on hand ${plan.onHand}`)
    check('the late date is exactly three weeks past the one he set',
      daysBetween(plan.expected.date, plan.late.date) === LATE_DAYS && plan.late.date === '2027-06-05',
      `${plan.expected.date} → ${plan.late.date} (${daysBetween(plan.expected.date, plan.late.date)} days)`)
    // The 6C rule: every printed figure is the figure the arithmetic used.
    const e = plan.expected, l = plan.late
    check('needed − on hand IS the short number, on both dates — the envelope check comes out the same',
      (e.reaches ? e.spare === plan.onHand - e.needed : e.short === e.needed - plan.onHand) &&
      (l.reaches ? l.spare === plan.onHand - l.needed : l.short === l.needed - plan.onHand),
      `expected ${e.needed} needed vs ${plan.onHand} → ${e.reaches ? `+${e.spare}` : `-${e.short}`} · late ${l.needed} → ${l.reaches ? `+${l.spare}` : `-${l.short}`}`)
    check('short on both dates, and the run-short day is stated only where it means something',
      !e.reaches && !l.reaches && !!e.runShort && e.runShort === l.runShort,
      `expected short ${e.short} by ${e.runShort} · late short ${l.short} by ${l.runShort}`)
    check('the later date is the harder one — three weeks costs exactly three weeks of feed',
      l.needed - e.needed === LATE_DAYS * plan.rate.balesPerDay && l.short > e.short,
      `${e.needed} → ${l.needed} (+${l.needed - e.needed}) · short ${e.short} → ${l.short}`)
    check('a full winter is not thin — no caveat when the feeding stands on more than the gate',
      !plan.thin && plan.feedDays === 65, `${plan.feedDays} feeding days · thin ${plan.thin}`)
  }

  // The reaches case: the same winter against a stack that covers it.
  const big = summarizeHay([count('c2', '2026-11-01', '2026-11-01T18:00:00Z', 4000), ...feeds], JAN5).onHand!
  const rich = planToTurnout({ turnout: '2027-05-15', onHand: big, feeding: feeds }, JAN5)
  check('when the stack covers it, it says so with the margin and names no run-short day',
    !rich.withheld && rich.expected.reaches && rich.expected.runShort === null && rich.expected.spare === rich.onHand - rich.expected.needed,
    rich.withheld ? `withheld ${rich.withheld}` : `${rich.onHand} on hand vs ${rich.expected.needed} needed → ${rich.expected.spare} to spare`)
}

{
  // ── Block 9: not enough winter yet says so, and never claims a worst case ───
  const NOV8 = new Date('2026-11-08T18:00:00Z').getTime()
  const c = count('c', '2026-11-01', '2026-11-01T18:00:00Z', 300)
  const five = ['2026-11-02', '2026-11-03', '2026-11-05', '2026-11-06', '2026-11-08'].map(d => fed(d, `${d}T18:00:00Z`, 8))
  // CHANGED, Block 58b: the span starts at the first FEEDING (Nov 2), not at
  // the count (Nov 1) — 7 days, was 8.
  const short = worstStretch([c, ...five], NOV8)!
  check('feeding shorter than fourteen days reports full:false — there is no worst fourteen days in it',
    !short.full && short.days === 7 && short.bales === 40, `${short.bales} bales over ${short.days} days · full ${short.full}`)

  const onHand = summarizeHay([c, ...five], NOV8).onHand!
  const plan = planToTurnout({ turnout: '2027-05-15', onHand, feeding: five }, NOV8)
  check('and the answer still appears, before the run-out date is allowed to — flagged thin, with the count of days',
    !plan.withheld && plan.thin && plan.feedDays === 5 && !plan.rate.full,
    plan.withheld ? `withheld ${plan.withheld}` : `${plan.feedDays} feeding days · thin ${plan.thin} · rate full ${plan.rate.full}`)
  // CHANGED, Block 58: fed on 5 of the last 14 days is now enough for the
  // recent-rate date (was withheld under the 7-days-overall gate): 260 on hand
  // ÷ (40 bales / 14 days) = 91 days.
  const r5 = summarizeHay([c, ...five], NOV8).runOut
  check('fed on 5 of the last 14 days — the recent-rate date now shows, 260 ÷ (40/14) = 91 days',
    !!r5.date && r5.daysLeft === 91 && r5.basis.daysWithEntries === 5, `runOut ${r5.date ?? r5.withheld} · ${r5.date ? r5.daysLeft : '-'} days`)
}

{
  // ── Block 9: what it refuses, and why ───────────────────────────────────────
  const NOW9 = new Date('2026-11-08T18:00:00Z').getTime()
  const c = count('c', '2026-11-01', '2026-11-01T18:00:00Z', 300)
  const f = fed('f', '2026-11-02T18:00:00Z', 8)
  const w = (o: Parameters<typeof planToTurnout>[0]) => { const r = planToTurnout(o, NOW9); return r.withheld ?? 'answered' }
  const onHand = summarizeHay([c, f], NOW9).onHand!
  check('no turnout date → it asks for the one thing only he can answer', w({ turnout: null, onHand, feeding: [f] }) === 'no_turnout', w({ turnout: null, onHand, feeding: [f] }))
  check('a turnout already past → it asks for the next one, never plans backwards', w({ turnout: '2026-05-15', onHand, feeding: [f] }) === 'turnout_past', w({ turnout: '2026-05-15', onHand, feeding: [f] }))
  check('no counted baseline → no on hand to compare against, and it says which', w({ turnout: '2027-05-15', onHand: null, feeding: [f] }) === 'no_baseline', w({ turnout: '2027-05-15', onHand: null, feeding: [f] }))
  check('nothing fed → no rate of his own, so no number is invented', w({ turnout: '2027-05-15', onHand, feeding: [] }) === 'no_feeding', w({ turnout: '2027-05-15', onHand, feeding: [] }))
}

{
  // ── Block 58, Ruling 1: a count is the hay at that moment ───────────────────
  // Dec 14, 2026 on the ranch (MST, UTC−7): 3:17 PM = 22:17Z. `made` is the
  // moment the record was made on the phone (073) and breaks a tie on ts.
  const NOW58 = new Date('2026-12-15T18:00:00Z').getTime()
  const D = '2026-12-14'
  const t = (hms: string) => `${D}T${hms}Z`
  const f = (id: string, ts: string, n: number, made = ts): HayEntry => ({ ...fed(id, ts, n), made })
  const c = (id: string, asOf: string, ts: string, n: number, made = ts): HayEntry => ({ ...count(id, asOf, ts, n), made })
  const st = (id: string, ts: string, n: number, made = ts): HayEntry => ({ id, type: 'bales_stacked', ts, bales: n, place_id: null, herd_lot_id: null, as_of: null, made })
  const read = (entries: HayEntry[]) => summarizeHay(sinceCount(entries), NOW58).onHand!
  const is = (name: string, entries: HayEntry[], want: number) => {
    const o = read(entries), whole = summarizeHay(entries, NOW58).onHand!
    check(name, o.bales === want && whole.bales === want, `on hand ${o.bales} (want ${want}) · ${o.baseline.bales} counted + ${o.stackedSince.bales} added − ${o.fedSince.bales} fed · uncut read ${whole.bales}`)
  }

  is('feed → count in the same minute: the count already includes that feeding → 200', [f('a', t('22:17:10'), 1), c('k', D, t('22:17:50'), 200)], 200)
  is('feed → count two minutes apart → 200', [f('a', t('22:15:00'), 1), c('k', D, t('22:17:00'), 200)], 200)
  is('count → feed: the feeding comes off the count → 199', [c('k', D, t('22:17:00'), 200), f('a', t('22:20:00'), 1)], 199)
  is('count, count again, feed: the later count stands and only the feeding after it counts → 208', [c('k1', D, t('22:17:00'), 200), c('k2', D, t('22:32:00'), 210), f('a', t('22:35:00'), 2)], 208)

  // Correct the count: the reader receives the correction in place of the
  // original, carrying the ORIGINAL's work time and its own later `made`.
  const corrected = c('kc', D, t('22:18:00'), 205, t('23:40:00'))
  is('feed, count, correct the count (200 → 205): still the hay at the moment of the count it replaced → 205', [f('a', t('22:17:00'), 1), corrected], 205)
  is('…and a feeding after the count but BEFORE the correction was made still comes off → 203', [f('a', t('22:17:00'), 1), corrected, f('b', t('22:30:00'), 2)], 203)

  // Void the count: the reader receives neither it nor the void row, so the count before it stands.
  const earlier = c('k0', '2026-12-10', '2026-12-10T18:00:00Z', 300)
  is('feed, count, void the count: falls back to the count before it, and every feeding since THAT count comes off → 295', [earlier, f('m', '2026-12-12T18:00:00Z', 4), f('a', t('22:17:00'), 1)], 295)

  // Back-dated: logged Dec 14 FOR Dec 10. No clock time — Dec 10's feedings count as after it.
  const back = [f('p', '2026-12-09T20:00:00Z', 1), f('q', '2026-12-10T15:00:00Z', 3), f('r', '2026-12-12T18:00:00Z', 2), c('kb', '2026-12-10', t('22:18:00'), 200)]
  is('back-dated count (logged Dec 14 for Dec 10): feedings ON Dec 10 and since come off, Dec 9 does not → 195', back, 195)
  const backX = explainOnHand(read(back)), nowX = explainOnHand(read([c('k', D, t('22:17:00'), 200), f('a', t('22:20:00'), 1)]))
  check('the equation names the day for a back-dated count, and the clock time for a count logged for its own day',
    read(back).baseline.cut === 'day' && backX.equation === '200 counted Thu, Dec 10, 2026 + 0 added − 5 fed = 195 bales on hand'
      && nowX.equation === '200 counted Mon, Dec 14, 2026, 3:17 PM + 0 added − 1 fed = 199 bales on hand',
    `"${backX.equation}" · "${nowX.equation}"`)

  // The audit, Dec 14 2026, AUDIT-1214 Dry Creek — every read along the way.
  const a1 = f('95f1', t('22:17:37'), 1), k200 = c('88bf', D, t('22:17:59'), 200), a2 = f('3a64', t('22:30:00'), 2)
  const k210 = c('80e3', D, t('22:32:28'), 210), k220 = c('3e8d', D, t('22:32:56'), 220), a3 = f('2797', t('22:35:18'), 2)
  is('audit 3:17 PM: fed 1, counted 200 → 200 (showed 199)', [a1, k200], 200)
  is('audit 3:30 PM: fed 2 → 198', [a1, k200, a2], 198)
  is('audit 3:32 PM: counted 210 → 210 (showed 207)', [a1, k200, a2, k210], 210)
  is('audit 3:32 PM: counted 220 → 220 (showed 217)', [a1, k200, a2, k210, k220], 220)
  is('audit 3:35 PM: fed 2 → 218 (showed 215)', [a1, k200, a2, k210, k220, a3], 218)
  const audit = read([a1, k200, a2, k210, k220, a3])
  check('the audit equation shows 220 counted and 2 fed — never a feeding the count already included',
    audit.fedSince.bales === 2 && audit.fedSince.entries === 1 && explainOnHand(audit).equation === '220 counted Mon, Dec 14, 2026, 3:32 PM + 0 added − 2 fed = 218 bales on hand',
    explainOnHand(audit).equation)
  const kept = sinceCount([a1, k200, a2, k210, k220, a3])
  check('the read and the arithmetic are one comparison: the cut keeps the three counts and the one feeding the equation subtracts',
    kept.length === 4 && kept.filter(e => e.type === 'hay_fed').map(e => e.id).join() === '2797', kept.map(e => e.id).join(' '))

  // A true tie — the same work time to the millisecond.
  const T = t('22:17:00')
  is('tie on work time, feeding MADE after the count → it comes off → 199', [c('k', D, T, 200, t('22:17:00')), f('a', T, 1, t('22:17:30'))], 199)
  is('tie on work time, feeding MADE before the count → the count includes it → 200', [c('k', D, T, 200, t('22:17:30')), f('a', T, 1, t('22:17:00'))], 200)
  is('true tie (same work time, same made): falls by id — the feeding with the LATER id comes off → 199', [c('k', D, T, 200), f('z', T, 1)], 199)
  is('true tie, feeding with the EARLIER id → the count includes it → 200', [c('k', D, T, 200), f('a', T, 1)], 200)
  is('two counts in a true tie: the later id stands', [c('k1', D, T, 200), c('k2', D, T, 210)], 210)

  // Stacking follows the same comparison (Kiehl Ranch's shape, Sep 24).
  is('stacked 73, then counted 23 the same morning, stacked 208 later: the count already holds the 73 → 231 (read 304 before Block 58)',
    [st('s1', '2026-09-24T14:58:05Z', 73), c('k', '2026-09-24', '2026-09-24T16:27:05Z', 23), st('s2', '2026-12-14T20:44:04Z', 208)], 231)
}

{
  // ── Block 58, Ruling 2: one answer to "how long will it last" ───────────────
  const NOW58 = new Date('2026-12-15T18:00:00Z').getTime()
  const c = count('c', '2026-11-01', '2026-11-01T18:00:00Z', 420)
  const day = (d: string, n: number) => fed(d, `${d}T18:00:00Z`, n)
  const old = ['2026-11-03', '2026-11-05', '2026-11-07', '2026-11-09', '2026-11-11', '2026-11-13', '2026-11-15', '2026-11-17'].map(d => day(d, 20))
  const verdict = (feeds: HayEntry[], cnt = c) => summarizeHay([cnt, ...old, ...feeds], NOW58)

  // Test Ranch's shape: plenty of feeding days overall, one in the last fourteen.
  const one = verdict([day('2026-12-14', 1)])
  check('fed on 1 of the last 14 days (8 feeding days before that): no date, no days — this said 3,472 days left',
    one.runOut.withheld === 'not_enough_feeding' && one.fed!.days === 9 && howLongWithheld(one.runOut) === NOT_ENOUGH_FEEDING && NOT_ENOUGH_FEEDING === 'Not enough recent feeding to say how long.',
    `runOut ${one.runOut.date ?? one.runOut.withheld} · "${howLongWithheld(one.runOut)}"`)
  const four = verdict(['2026-12-08', '2026-12-10', '2026-12-12', '2026-12-14'].map(d => day(d, 8)))
  check(`fed on 4 of the last 14 days: still the one line (the gate is ${MIN_WINDOW_FEED_DAYS})`, four.runOut.withheld === 'not_enough_feeding' && four.burnRate!.daysWithEntries === 4, `runOut ${four.runOut.date ?? four.runOut.withheld} · ${four.burnRate!.daysWithEntries} of 14`)
  const five = verdict(['2026-12-06', '2026-12-08', '2026-12-10', '2026-12-12', '2026-12-14'].map(d => day(d, 8)))
  // 420 − 160 − 40 = 220 on hand; 40 bales / 14 days; 220 ÷ (40/14) = 77 days.
  check('fed on 5 of the last 14 days: the date renders — 220 ÷ (40/14) = 77 days', !!five.runOut.date && five.runOut.daysLeft === 77 && five.onHand!.bales === 220 && howLongWithheld(five.runOut) === null,
    `on hand ${five.onHand!.bales} · ${five.runOut.date ? five.runOut.daysLeft : five.runOut.withheld} days`)
  // Light feeding on enough days against a big stack: 5 bales / 14 days, 5,000 counted → thousands of days.
  const far = verdict(['2026-12-06', '2026-12-08', '2026-12-10', '2026-12-12', '2026-12-14'].map(d => day(d, 1)), count('c', '2026-11-01', '2026-11-01T18:00:00Z', 5000))
  check(`a date more than ${MAX_RUNOUT_DAYS} days out never renders — it is the one line`, far.runOut.withheld === 'not_enough_feeding' && far.burnRate!.daysWithEntries === 5, `runOut ${far.runOut.date ?? far.runOut.withheld}`)
  // The edge of the cap: 14 bales in the window = 1 bale/day.
  const feeds14 = ['2026-12-06', '2026-12-08', '2026-12-10', '2026-12-12'].map(d => day(d, 3)).concat(day('2026-12-14', 2))
  const at400 = verdict(feeds14, count('c', '2026-11-01', '2026-11-01T18:00:00Z', 400 + 160 + 14))
  const at401 = verdict(feeds14, count('c', '2026-11-01', '2026-11-01T18:00:00Z', 401 + 160 + 14))
  check('exactly 400 days renders; 401 does not', at400.runOut.date !== undefined && at400.runOut.daysLeft === 400 && at401.runOut.withheld === 'not_enough_feeding',
    `400 → ${at400.runOut.date ?? at400.runOut.withheld} · 401 → ${at401.runOut.date ?? at401.runOut.withheld}`)
  const none = verdict([])
  check('nothing fed in the last 14 days: the one line', none.runOut.withheld === 'not_enough_feeding' && none.burnRate === null, `runOut ${none.runOut.date ?? none.runOut.withheld}`)
  // Ranch reads the same verdict: no days-left, no rate to divide by, the one line.
  const ranch = hayNumber(one)!, ranch5 = hayNumber(five)!
  check('Ranch reads the same verdict as the hay page: withheld → no days, no rate, the one line; answered → the same days',
    ranch.daysLeft === null && ranch.rate === null && ranch.withheld === NOT_ENOUGH_FEEDING && ranch5.daysLeft === 77 && ranch5.withheld === null,
    `withheld: days ${ranch.daysLeft} · "${ranch.withheld}" — answered: ${ranch5.daysLeft} days`)
}

{
  // ── Block 58b: a count corrects the balance. It does not erase how fast we feed.
  // The read, as getHayLedger assembles it: `entries` is the count and what
  // came after (the balance); `feeding` is every standing feeding of the last
  // RATE_LOOKBACK_DAYS (the rates). Dec 16, 2026, 11:00 AM on the ranch.
  const NOW = new Date('2026-12-16T18:00:00Z').getTime()
  const TURNOUT = '2027-05-15'
  const left = (r: ReturnType<typeof summarizeHay>['runOut']) => (r.date ? r.daysLeft : null)
  const day = (d: string, n: number, hm = '15:00') => fed(`f${d}${hm}`, `${d}T${hm}:00Z`, n)
  const read = (all: HayEntry[]) => {
    const entries = sinceCount(all), feeding = recentFeeding(all, NOW)
    const summary = summarizeHay(entries, NOW, feeding)
    return { entries, feeding, summary, old: summarizeHay(entries, NOW), plan: planToTurnout({ turnout: TURNOUT, onHand: summary.onHand, feeding }, NOW) }
  }
  const tenDays = Array.from({ length: 10 }, (_, i) => day(addDays('2026-12-06', i), 8))   // Dec 6–15, 8 a day
  const today = count('k', '2026-12-16', '2026-12-16T14:00:00Z', 300)                      // 7:00 AM, before anyone opens the app

  // 1 — ten days of feeding, then a count this morning, nothing fed after.
  const one = read([...tenDays, today])
  // 80 bales / 14 days; 300 ÷ (80/14) = 52.5 → 52 days.
  check('58b-1: ten days of feeding, then a count today: on hand IS the count, and days-left shows from the ten days (was withheld)',
    one.summary.onHand!.bales === 300 && one.summary.onHand!.fedSince.bales === 0 && left(one.summary.runOut) === 52 && one.summary.burnRate!.daysWithEntries === 10 && one.old.runOut.withheld === 'not_enough_feeding',
    `on hand ${one.summary.onHand!.bales} · ${one.summary.runOut.date ? `${one.summary.runOut.daysLeft} days, fed on ${one.summary.burnRate!.daysWithEntries} of 14` : one.summary.runOut.withheld} · before this block: ${one.old.runOut.date ?? one.old.runOut.withheld}`)
  check('58b-1: the equation is Block 58\'s to the bale, and the balance lists hold nothing from before the count',
    explainOnHand(one.summary.onHand!).equation === '300 counted Wed, Dec 16, 2026, 7:00 AM + 0 added − 0 fed = 300 bales on hand' && one.summary.fed === null && one.entries.length === 1 && one.feeding.length === 10,
    `"${explainOnHand(one.summary.onHand!).equation}" · since-count fed ${one.summary.fed?.bales ?? 'none'} · entries ${one.entries.length} · feeding ${one.feeding.length}`)

  // 2 — the same, with one feeding after the count.
  const two = read([...tenDays, today, day('2026-12-16', 8, '16:00')])
  // 88 bales / 14 days over 11 days; 292 ÷ (88/14) = 46.45 → 46 days.
  check('58b-2: one feeding after the count comes off it (292), and the rate reads all eleven days',
    two.summary.onHand!.bales === 292 && two.summary.onHand!.fedSince.entries === 1 && two.summary.burnRate!.daysWithEntries === 11 && two.summary.burnRate!.bales === 88 && left(two.summary.runOut) === 46 && two.summary.fed!.days === 1,
    `on hand ${two.summary.onHand!.bales} · ${two.summary.burnRate!.bales} bales on ${two.summary.burnRate!.daysWithEntries} of 14 · ${two.summary.runOut.date ? two.summary.runOut.daysLeft : two.summary.runOut.withheld} days`)

  // 3 — a feeding before the count never moves the balance, whatever its size.
  const sizes = [1, 8, 500, 100_000].map(n => read([...tenDays.slice(1), day('2026-12-06', n), today, day('2026-12-16', 8, '16:00')]).summary.onHand!.bales)
  check('58b-3: a feeding before the count never changes on hand, whatever its size', sizes.every(b => b === 292), `on hand ${sizes.join(' · ')} with 1, 8, 500 and 100,000 bales fed ten days before the count`)

  // 4 — the correction chain. The reader never receives a voided line or a
  // superseded original; a correction arrives in the original's place.
  const voided = read([...tenDays.slice(1), today])                                   // Dec 6 voided
  const corrected = read([...tenDays.slice(1), day('2026-12-06', 2), today])          // Dec 6 corrected 8 → 2
  check('58b-4: a voided feeding before the count is not in the rate; a corrected one counts as corrected, once',
    voided.summary.burnRate!.bales === 72 && voided.summary.burnRate!.daysWithEntries === 9 && corrected.summary.burnRate!.bales === 74 && corrected.summary.burnRate!.entries === 10 && voided.summary.onHand!.bales === 300 && corrected.summary.onHand!.bales === 300,
    `voided: ${voided.summary.burnRate!.bales} bales on ${voided.summary.burnRate!.daysWithEntries} days · corrected 8 → 2: ${corrected.summary.burnRate!.bales} bales, ${corrected.summary.burnRate!.entries} lines · on hand ${voided.summary.onHand!.bales} / ${corrected.summary.onHand!.bales}`)

  // 5 — four feeding days in the window, a count in the middle: still withheld.
  const four = read([day('2026-12-08', 8), day('2026-12-10', 8), count('m', '2026-12-11', '2026-12-11T18:00:00Z', 300), day('2026-12-13', 8), day('2026-12-15', 8)])
  check('58b-5: feeding on 4 of the last 14 days with a count in the middle: still the one line, and on hand is the count less the two since',
    four.summary.runOut.withheld === 'not_enough_feeding' && four.summary.burnRate!.daysWithEntries === 4 && four.summary.onHand!.bales === 284 && howLongWithheld(four.summary.runOut) === NOT_ENOUGH_FEEDING,
    `runOut ${four.summary.runOut.date ?? four.summary.runOut.withheld} · ${four.summary.burnRate!.daysWithEntries} of 14 · on hand ${four.summary.onHand!.bales}`)

  // 6 — a heavy fortnight that ended before the count.
  const snap = Array.from({ length: 14 }, (_, i) => day(addDays('2026-11-10', i), 20))   // Nov 10–23, 20 a day
  const light = Array.from({ length: 22 }, (_, i) => day(addDays('2026-11-24', i), 6))   // Nov 24 – Dec 15
  const six = read([...snap, ...light, today])
  const sixOld = worstStretch(six.entries, NOW)
  check('58b-6: the worst stretch is the heavy fortnight that ended before the count — and the plan is worked at it against the counted balance',
    !six.plan.withheld && six.plan.rate.full && six.plan.rate.balesPerDay === 20 && six.plan.rate.from === '2026-11-10' && six.plan.rate.to === '2026-11-23' && six.plan.onHand === 300 && six.plan.feedDays === 36 && !six.plan.thin && sixOld === null,
    six.plan.withheld ? `withheld ${six.plan.withheld}` : `${six.plan.rate.balesPerDay} bales/day · ${six.plan.rate.from}–${six.plan.rate.to} · full ${six.plan.rate.full} · on hand ${six.plan.onHand} · ${six.plan.feedDays} feeding days · before this block: ${sixOld ? sixOld.balesPerDay : 'no feeding to plan at'}`)
  // The domain starts at the first feeding, not the count; fewer than 14 days stays honest.
  const young = read([count('old', '2026-11-01', '2026-11-01T18:00:00Z', 900), ...tenDays.slice(4), today])   // six days, Dec 10–15, and a November count
  check('58b-6: fewer than 14 days of feeding is full:false whatever counts sit before it — measured from the first feeding',
    !young.plan.withheld && !young.plan.rate.full && young.plan.rate.from === '2026-12-10' && young.plan.rate.days === 7 && young.plan.rate.bales === 48 && young.plan.thin && young.plan.feedDays === 6,
    young.plan.withheld ? `withheld ${young.plan.withheld}` : `${young.plan.rate.bales} bales over ${young.plan.rate.days} days from ${young.plan.rate.from} · full ${young.plan.rate.full} · thin ${young.plan.thin}`)

  // 7 — a back-dated count (logged today FOR Dec 12: the day rule).
  const back = read([...tenDays, count('b', '2026-12-12', '2026-12-16T14:00:00Z', 300)])
  // Dec 12–15 come off (32); the rate is the same ten days as case 1.
  check('58b-7: a back-dated count cuts the balance by its day (300 − 32 = 268) and the rate reads the same ten days',
    back.summary.onHand!.baseline.cut === 'day' && back.summary.onHand!.bales === 268 && back.summary.burnRate!.bales === 80 && back.summary.burnRate!.daysWithEntries === 10 && left(back.summary.runOut) === 46 && !back.plan.withheld && back.plan.rate.bales === 80,
    `cut ${back.summary.onHand!.baseline.cut} · on hand ${back.summary.onHand!.bales} · ${back.summary.burnRate!.bales} bales on ${back.summary.burnRate!.daysWithEntries} of 14 · ${back.summary.runOut.date ? back.summary.runOut.daysLeft : back.summary.runOut.withheld} days`)

  // The look-back is one constant, and it is a ranch-day edge.
  const edge = recentFeeding([day(addDays('2026-12-16', -(RATE_LOOKBACK_DAYS - 1)), 5), day(addDays('2026-12-16', -RATE_LOOKBACK_DAYS), 5), today], NOW)
  check(`the rates read ${RATE_LOOKBACK_DAYS} ranch days of feeding and no further; a count is never in the list`, RATE_LOOKBACK_DAYS === 180 && edge.length === 1 && edge[0].type === 'hay_fed', `${edge.length} of 2 feedings kept`)

  // ── Block 65: "Feed used this season" reads this season, not fed-since-the-count.
  // Ten days at 8 a day, then a count this morning: fed since the count is 0, and the season still fed 80.
  const season = hayNumber(one.summary, one.feeding, NOW)!
  check('65: a recount does not shrink "Feed used this season" — 80 bales over ten days stand, though nothing was fed after the count',
    season.fedSince === 0 && season.fedThisSeason?.bales === 80 && season.fedThisSeason.entries === 10 && season.fedThisSeason.days === 10,
    `fed since the count ${season.fedSince} · this season ${season.fedThisSeason?.bales} bales · ${season.fedThisSeason?.entries} feedings over ${season.fedThisSeason?.days} days`)
  // Dec 16: the ranch year began Jan 1, the feeding list reaches Jun 20 — the line says "since Jun 20", never "this season".
  check('65: the ranch year began before the feeding list does (Dec 16 → Jun 20), so the line is "since" that day on its own terms',
    season.fedThisSeason?.since === addDays('2026-12-16', -(RATE_LOOKBACK_DAYS - 1)), `since ${season.fedThisSeason?.since}`)
  // Mar 1, 2027: the ranch year began Jan 1, inside the list — December's feeding is last year's and is not in it.
  const MAR = new Date('2027-03-01T18:00:00Z').getTime()
  const spring = seasonFeed([day('2026-12-20', 9), day('2027-01-05', 4), day('2027-02-10', 6), today], MAR)
  check('65: inside the look-back the season is the ranch year — January and February count (10), December does not, a count is not a feeding',
    spring?.bales === 10 && spring.entries === 2 && spring.since === null, `${spring?.bales} bales · ${spring?.entries} feedings · since ${spring?.since}`)
  check('65: no feeding this season is no line at all', seasonFeed([today], NOW) === null && hayNumber(one.summary, [], NOW)!.fedThisSeason === null, 'null')
}

{
  // ── Block 66: the usual. Set the feeding once; record only what changed. ──────
  // PK's table. Count 700 on Dec 16 at 10:00. Usual 7 a day to Heavies, set Dec 16.
  // Every read is at noon on the ranch (19:00Z in December).
  const noon = (d: string) => new Date(`${d}T19:00:00Z`).getTime()
  const H = 'lot-heavies', S = 'lot-second'
  const LOTS: UsualLot[] = [{ id: H, label: 'Heavy cows', head: 300, goneOn: null }, { id: S, label: 'Yearlings', head: 80, goneOn: null }]
  const C = count('c66', '2026-12-16', '2026-12-16T17:00:00Z', 700)
  const U7: UsualRow = { id: 'u7', lotId: H, bales: 7, every: 1, from: '2026-12-16', setAt: '2026-12-16T17:05:00Z', headAt: 300 }
  const ok = (d: string, heads: Record<string, number> = { [H]: 300 }): UsualOk => ({ id: `ok${d}`, ts: `${d}T18:00:00Z`, lotIds: [H], heads })
  const rec = (d: string, n: number, lot: string | null = H) => fed(`r${d}${lot}`, `${d}T15:00:00Z`, n, { herd_lot_id: lot })
  const read = (day: string, o: Partial<UsualInput> & { turnout?: string } = {}) => {
    const now = noon(day)
    const recorded = o.recorded ?? [C]
    const usual = readUsual({ rows: o.rows ?? [U7], oks: o.oks ?? [], turnouts: o.turnouts ?? [], lots: o.lots ?? LOTS, recorded, skips: o.skips ?? [] }, now)
    const entries = sinceCount(recorded), feeding = recentFeeding(recorded, now)
    const summary = summarizeHay(entries, now, feeding, usual)
    return { usual, summary, bales: summary.onHand!.bales, o: summary.onHand!, now, entries, feeding }
  }
  const table: string[] = []
  const row = (name: string, want: number, got: number, extra = '') => { table.push(`  ${name.padEnd(78)} ${String(want).padStart(4)}  ${String(got).padStart(4)}${extra ? `  ${extra}` : ''}`); check(`66: ${name} → ${want}`, got === want, `on hand ${got}${extra ? ` · ${extra}` : ''}`) }

  const a = read('2026-12-20')
  row('read Dec 20, nothing recorded (17th, 18th, 19th)', 679, a.bales)
  check('66: an assumed day is never a recorded one — nothing "fed", no entries, no rate window; the number says about',
    a.o.fedSince.bales === 0 && a.o.fedSince.entries === 0 && a.summary.fed === null && a.summary.burnRate === null && a.o.byUsual.bales === 21 && a.o.byUsual.days === 3 && a.o.about === true,
    `recorded ${a.o.fedSince.bales} in ${a.o.fedSince.entries} entries · by the usual ${a.o.byUsual.bales} on ${a.o.byUsual.days} days · about ${a.o.about}`)
  check('66: first case run-out — 679 ÷ 7 = 97 days from Dec 20 = Mar 27, 2027, at the usual, no 5-of-14 gate',
    !!a.summary.runOut.date && a.summary.runOut.daysLeft === 97 && a.summary.runOut.date === '2027-03-27' && a.summary.runOut.basis.byUsual === true && a.summary.runOut.basis.balesPerDay === 7,
    a.summary.runOut.date ? `${a.summary.runOut.daysLeft} days → ${a.summary.runOut.date}` : `withheld ${a.summary.runOut.withheld}`)

  // PK, Dec 19 — the run-out is whole days from the RANCH's own day, whatever the clock says elsewhere.
  // 11:30 at night on Dec 20 at the ranch is Dec 21 in UTC, and 97 days on is past the spring time change.
  {
    const late = new Date('2026-12-21T06:30:00Z').getTime()
    const u = readUsual({ rows: [U7], oks: [], turnouts: [], lots: LOTS, recorded: [C], skips: [] }, late)
    const s = summarizeHay(sinceCount([C]), late, recentFeeding([C], late), u)
    check('66: read at 11:30 at night on Dec 20 — still 679 ÷ 7 = 97 days from Dec 20 = Mar 27 (not the UTC day, not a day long past the time change)',
      s.onHand!.bales === 679 && !!s.runOut.date && s.runOut.daysLeft === 97 && s.runOut.date === '2027-03-27',
      s.runOut.date ? `${s.onHand!.bales} on hand · ${s.runOut.daysLeft} days → ${s.runOut.date}` : `withheld ${s.runOut.withheld}`)
    // The same rule with no usual: 14 days at 7 recorded, read late at night.
    const fourteen = Array.from({ length: 14 }, (_, i) => fed(`n${i}`, `${addDays('2026-12-07', i)}T15:00:00Z`, 7, { herd_lot_id: H }))
    const rec14 = [count('cn', '2026-12-20', '2026-12-20T17:00:00Z', 679), ...fourteen]
    const n = summarizeHay(sinceCount(rec14), late, recentFeeding(rec14, late))
    check('66: the recorded rate follows the same rule — 679 ÷ 7 read at 11:30 at night on Dec 20 = Mar 27',
      !!n.runOut.date && n.runOut.daysLeft === 97 && n.runOut.date === '2027-03-27', n.runOut.date ? `${n.runOut.daysLeft} days → ${n.runOut.date}` : `withheld ${n.runOut.withheld}`)
  }
  // PK, Dec 19 — a mixed ranch. Heavies on a usual of 7; Yearlings have no usual and are fed 2 a day by hand.
  {
    const other = (days: number, from: string) => Array.from({ length: days }, (_, i) => rec(addDays(from, i), 2, S))
    const m14 = read('2026-12-20', { recorded: [C, ...other(14, '2026-12-07')] })
    const r14 = m14.summary.runOut
    check('66 (mixed ranch): a usual of 7 plus a bunch with no usual fed 2 a day for 14 days runs out at 9 a day, and the line says both parts',
      !!r14.date && r14.basis.balesPerDay === 9 && r14.basis.added?.balesPerDay === 2 && r14.basis.added.usualPerDay === 7 && r14.basis.daysWithEntries === 14 && r14.daysLeft === Math.floor(m14.bales / 9) && r14.date === addDays('2026-12-20', r14.daysLeft)
        && usualRateWords(r14.basis).words === 'the usual 7.0 plus 2.0 recorded for other feeding (fed on 14 of the last 14 days)',
      r14.date ? `${m14.bales} ÷ ${r14.basis.balesPerDay} = ${r14.daysLeft} days → ${r14.date} · "${usualRateWords(r14.basis).words}"` : `withheld ${r14.withheld}`)
    const m3 = read('2026-12-20', { recorded: [C, ...other(3, '2026-12-17')] })
    const r3 = m3.summary.runOut
    check('66 (mixed ranch): the same with only 3 feeding days runs out at 7 — the usual stands alone and the line says "the usual"',
      !!r3.date && r3.basis.balesPerDay === 7 && !r3.basis.added && r3.daysLeft === Math.floor(m3.bales / 7) && usualRateWords(r3.basis).alone && usualRateWords(r3.basis).words === 'the usual',
      r3.date ? `${m3.bales} ÷ ${r3.basis.balesPerDay} = ${r3.daysLeft} days → ${r3.date} · "${usualRateWords(r3.basis).words}"` : `withheld ${r3.withheld}`)
    // A feeding recorded FOR the bunch on the usual stood in for its usual day: never added on top.
    const twice = read('2026-12-20', { recorded: [C, ...Array.from({ length: 14 }, (_, i) => rec(addDays('2026-12-07', i), 9, H))] })
    check('66 (mixed ranch): 14 days recorded for the bunch ON the usual add nothing — the rate is 7, never 7 + 9',
      !!twice.summary.runOut.date && twice.summary.runOut.basis.balesPerDay === 7 && !twice.summary.runOut.basis.added, twice.summary.runOut.date ? `${twice.summary.runOut.basis.balesPerDay} a day` : 'withheld')
    // No-bunch feeding is "other" unless there is a no-bunch usual.
    const loose = Array.from({ length: 14 }, (_, i) => rec(addDays('2026-12-07', i), 2, null))
    const UN: UsualRow = { id: 'un', lotId: null, bales: 3, every: 1, from: '2026-12-16', setAt: '2026-12-16T17:06:00Z', headAt: null }
    const a1 = read('2026-12-20', { recorded: [C, ...loose] }).summary.runOut, a2 = read('2026-12-20', { recorded: [C, ...loose], rows: [U7, UN] }).summary.runOut
    check('66 (mixed ranch): feeding with no bunch is added (9) unless a no-bunch usual speaks for it (7 + 3 = 10, nothing added)',
      !!a1.date && a1.basis.balesPerDay === 9 && !!a2.date && a2.basis.balesPerDay === 10 && !a2.basis.added, `${a1.date ? a1.basis.balesPerDay : 'withheld'} · ${a2.date ? a2.basis.balesPerDay : 'withheld'}`)
  }

  const nine = read('2026-12-20', { recorded: [C, rec('2026-12-18', 9)] })
  row('9 recorded on the 18th', 677, nine.bales)
  check('66: the line says where the number came from', explainOnHand(nine.o).equation === '700 counted Dec 16 − 14 by the usual − 9 recorded = about 677' && explainOnHand(nine.o).balance === 'about 677 bales on hand', explainOnHand(nine.o).equation)
  const nineSkip = read('2026-12-20', { recorded: [C, rec('2026-12-18', 9)], skips: [{ lotId: H, ts: '2026-12-19T15:00:00Z' }] })
  row('and the 19th skipped', 684, nineSkip.bales)

  const R = count('c66b', '2026-12-20', '2026-12-20T20:00:00Z', 680)
  row('recount 680 on Dec 20 at 13:00, read Dec 21', 680, read('2026-12-21', { recorded: [C, R] }).bales)
  row('same, read Dec 22', 673, read('2026-12-22', { recorded: [C, R] }).bales)
  const U8: UsualRow = { id: 'u8', lotId: H, bales: 8, every: 1, from: '2026-12-22', setAt: '2026-12-22T15:00:00Z', headAt: 300 }
  row('usual changes to 8 from Dec 22, read Dec 24', 657, read('2026-12-24', { recorded: [C, R], rows: [U7, U8] }).bales)
  row('delete the 9 on the 18th (before the recount, 19th skipped)', 686, read('2026-12-20', { skips: [{ lotId: H, ts: '2026-12-19T15:00:00Z' }] }).bales)

  const U2: UsualRow = { id: 'u2', lotId: S, bales: 2, every: 1, from: '2026-12-16', setAt: '2026-12-16T17:06:00Z', headAt: 80 }
  const two = read('2026-12-20', { rows: [U7, U2], recorded: [C, rec('2026-12-18', 9)] })
  const second18 = two.usual.days.filter(e => e.herd_lot_id === S && e.ts.startsWith('2026-12-18'))
  row('a second bunch on 2 a day; the 18th changed for Heavies only', 671, two.bales, `the second bunch eats ${second18[0]?.bales ?? 0} on the 18th`)
  check('66: the second bunch still eats 2 that day, and Heavies has no assumed day on the 18th', second18.length === 1 && second18[0].bales === 2 && !two.usual.days.some(e => e.herd_lot_id === H && e.ts.startsWith('2026-12-18')), `${second18.length} assumed for the second bunch on the 18th`)

  const UEO: UsualRow = { id: 'ueo', lotId: H, bales: 7, every: 2, from: '2026-12-17', setAt: '2026-12-16T17:05:00Z', headAt: 300 }
  row('every other day from Dec 17, read Dec 20, nothing recorded (17th and 19th)', 686, read('2026-12-20', { rows: [UEO] }).bales)

  // No usual at all: the summary is the one this harness has locked above, key for key.
  {
    const now = noon('2026-12-20'), all = [C, rec('2026-12-17', 7), rec('2026-12-18', 9), rec('2026-12-19', 7)]
    const none = readUsual({ rows: [], oks: [ok('2026-12-18')], turnouts: ['2026-12-19'], lots: LOTS, recorded: all, skips: [{ lotId: H, ts: '2026-12-19T15:00:00Z' }] }, now)
    const entries = sinceCount(all), feeding = recentFeeding(all, now)
    const withIt = summarizeHay(entries, now, feeding, none), without = summarizeHay(entries, now, feeding)
    const same = (x: typeof withIt) => JSON.stringify({ ...x, onHand: x.onHand && { bales: x.onHand.bales, baseline: x.onHand.baseline, stackedSince: x.onHand.stackedSince, fedSince: x.onHand.fedSince } })
    const p1 = planToTurnout({ turnout: '2027-05-15', onHand: withIt.onHand, feeding, usual: none }, now), p0 = planToTurnout({ turnout: '2027-05-15', onHand: without.onHand, feeding }, now)
    check('66: no usual at all — the summary, the run-out verdict and the turnout plan are unchanged to the bale (and the equation is the old one)',
      none === NO_USUAL && same(withIt) === same(without) && withIt.onHand!.bales === 677 && withIt.onHand!.about === false && withIt.onHand!.byUsual.bales === 0 && JSON.stringify(p1) === JSON.stringify(p0) && /\+ 0 added − 23 fed = 677 bales on hand$/.test(explainOnHand(withIt.onHand!).equation),
      `on hand ${withIt.onHand!.bales} · about ${withIt.onHand!.about} · run-out ${withIt.runOut.date ?? withIt.runOut.withheld} · "${explainOnHand(withIt.onHand!).equation}"`)
    row('no usual at all (7, 9 and 7 recorded)', 677, withIt.onHand!.bales, 'every other number in this harness ran with no usual')
  }

  const quiet = read('2026-01-10'.replace('2026', '2027'))
  row('nobody touches it, read Jan 10', 602, quiet.bales, `as of ${quiet.o.stalledAsOf} · run-out ${quiet.summary.runOut.date ?? quiet.summary.runOut.withheld}`)
  const ask = usualAsk(quiet.usual, quiet.bales)
  check(`66: after ${USUAL_STOP_DAYS} quiet days the number stops and says so — "602 on Dec 30. Still feeding 7 to Heavy cows?" — and no run-out date shows`,
    quiet.o.stalledAsOf === '2026-12-30' && !quiet.summary.runOut.date && quiet.summary.runOut.withheld === 'usual_unanswered' && howLongWithheld(quiet.summary.runOut) === null && ask?.kind === 'stalled' && ask.line === '602 on Dec 30. Still feeding 7 to Heavy cows?',
    `stopped ${quiet.o.stalledAsOf} · ${quiet.summary.runOut.date ?? quiet.summary.runOut.withheld} · "${ask?.line}"`)
  const d23 = usualAsk(read('2026-12-23').usual, 0), d24 = usualAsk(read('2026-12-24').usual, 0)
  check(`66: after ${USUAL_ASK_DAYS} quiet days Today asks one line; on the seventh it does not`, d23 === null && d24?.kind === 'quiet' && d24.line === 'Still feeding 7 to Heavy cows?' && read('2026-12-24').bales === 651, `Dec 23: ${d23?.line ?? 'nothing'} · Dec 24: "${d24?.line}"`)
  const several = usualAsk(read('2026-12-24', { rows: [U7, U2] }).usual, 0)
  check('66: several quiet usuals are one line for the whole ranch', several?.line === 'Still feeding the usual to 2 bunches?' && several.usuals.length === 2, `"${several?.line}"`)

  const answered = read('2027-01-10', { oks: [ok('2027-01-10')] })
  row('then "Still right" on Jan 10 (Dec 17 through Jan 9)', 532, answered.bales, `run-out ${answered.summary.runOut.date ?? answered.summary.runOut.withheld}`)
  check('66: "Still right" fills the gap, brings the run-out back, and is never a feeding', answered.o.stalledAsOf === null && !!answered.summary.runOut.date && answered.o.fedSince.entries === 0 && usualAsk(answered.usual, 532) === null, `stalled ${answered.o.stalledAsOf} · ${answered.summary.runOut.date}`)

  const U5: UsualRow = { id: 'u5', lotId: H, bales: 5, every: 1, from: '2026-12-27', setAt: '2027-01-06T16:00:00Z', headAt: 300 }
  const oks = [ok('2026-12-23'), ok('2026-12-30')]
  row('"Still right" Dec 23 and Dec 30; on Jan 6 changed to 5 starting Dec 27', 580, read('2027-01-06', { rows: [U7, U5], oks }).bales)
  row('same, but 7 was RECORDED on Dec 28', 578, read('2027-01-06', { rows: [U7, U5], oks, recorded: [C, rec('2026-12-28', 7)] }).bales)

  const out = read('2026-12-23', { turnouts: ['2026-12-20'] })
  row('turnout set for Dec 20, read Dec 23 (the 17th, 18th, 19th, then it ends)', 679, out.bales, `${out.usual.live.length} usual in force`)
  check('66: after turnout no usual is in force — nothing is asked, and the run-out is the recorded-feeding verdict again', out.usual.live.length === 0 && usualAsk(out.usual, 679) === null && out.summary.runOut.withheld === 'not_enough_feeding' && out.o.about === true, `${out.summary.runOut.date ?? out.summary.runOut.withheld}`)

  const fewer = read('2026-12-20', { lots: [{ ...LOTS[0], head: 220 }, LOTS[1]] })
  const headAsk = usualAsk(fewer.usual, fewer.bales)
  const once = usualAsk(read('2026-12-20', { lots: [{ ...LOTS[0], head: 220 }, LOTS[1]], oks: [ok('2026-12-20', { [H]: 220 })] }).usual, 679)
  row('head set from 300 to 220 (the number does not move)', 679, fewer.bales, `Today asks "${headAsk?.line}"`)
  check('66: a changed head moves nothing, Today asks once, and "Still right" is the end of it', headAsk?.kind === 'head' && headAsk.line === 'Heavy cows went from 300 to 220 head. Still 7 bales?' && fewer.usual.live[0].bales === 7 && once === null, `"${headAsk?.line}" · after Still right: ${once?.line ?? 'nothing'}`)

  // The edges the table does not name.
  const extra = read('2026-12-20', { recorded: [C, rec('2026-12-18', 9, null)] })
  check('66: a feeding recorded with no bunch is extra beside a bunch\'s usual — "700 counted Dec 16 − 21 by the usual − 9 recorded = about 670"', extra.bales === 670 && explainOnHand(extra.o).equation === '700 counted Dec 16 − 21 by the usual − 9 recorded = about 670', explainOnHand(extra.o).equation)
  const UN: UsualRow = { id: 'un', lotId: null, bales: 7, every: 1, from: '2026-12-16', setAt: '2026-12-16T17:05:00Z', headAt: null }
  check('66: the same feeding replaces a no-bunch usual for its day', read('2026-12-20', { rows: [UN], recorded: [C, rec('2026-12-18', 9, null)] }).bales === 677, `on hand ${read('2026-12-20', { rows: [UN], recorded: [C, rec('2026-12-18', 9, null)] }).bales}`)
  check('66: today is never filled — a read on the day it was set moves nothing', read('2026-12-16').bales === 700 && read('2026-12-17').bales === 700 && read('2026-12-18').bales === 693, `Dec 16 ${read('2026-12-16').bales} · Dec 17 ${read('2026-12-17').bales} · Dec 18 ${read('2026-12-18').bales}`)
  const gone = read('2026-12-23', { lots: [{ ...LOTS[0], head: 0, goneOn: '2026-12-20' }, LOTS[1]] })
  check('66: a bunch that is gone ends its own usual on that day', gone.bales === 679 && gone.usual.live.length === 0, `on hand ${gone.bales} · ${gone.usual.live.length} in force`)
  const STOP: UsualRow = { id: 'ustop', lotId: H, bales: 0, every: 1, from: '2026-12-19', setAt: '2026-12-19T15:00:00Z', headAt: 300 }
  check('66: stopping it ends it on a day', read('2026-12-23', { rows: [U7, STOP] }).bales === 686 && read('2026-12-23', { rows: [U7, STOP] }).usual.live.length === 0, `on hand ${read('2026-12-23', { rows: [U7, STOP] }).bales}`)
  const fedSame = read('2026-12-20', { recorded: [C, rec('2026-12-17', 7), rec('2026-12-18', 7), fed('again', '2026-12-18T22:00:00Z', 2, { herd_lot_id: H })] })
  check('66: Fed records the usual and Feed again adds to the day — recorded 16, by the usual 7', fedSame.bales === 677 && fedSame.o.fedSince.bales === 16 && fedSame.o.byUsual.bales === 7, `on hand ${fedSame.bales} · recorded ${fedSame.o.fedSince.bales} · by the usual ${fedSame.o.byUsual.bales}`)
  const plan = planToTurnout({ turnout: '2027-05-15', onHand: a.o, feeding: a.feeding, usual: a.usual }, a.now)
  check('66: the turnout plan reads the same list; shorter than fourteen days it plans at the usual and says so', !plan.withheld && plan.atUsual === true && plan.rate.balesPerDay === 7 && plan.thin === false && plan.expected.needed === 7 * daysBetween('2026-12-20', '2027-05-15'), plan.withheld ? plan.withheld : `at the usual ${plan.atUsual} · ${plan.rate.balesPerDay}/day · ${plan.expected.needed} needed`)
  const long = read('2027-01-06', { oks: [ok('2026-12-23'), ok('2026-12-30')], recorded: [C, rec('2026-12-28', 20)] })
  const longPlan = planToTurnout({ turnout: '2027-05-15', onHand: long.o, feeding: long.feeding, usual: long.usual }, long.now)
  check('66: with fourteen days in the list the plan is his heaviest fourteen — assumed days and the recorded 20 together', !longPlan.withheld && !longPlan.atUsual && longPlan.rate.full && longPlan.rate.bales === 13 * 7 + 20, longPlan.withheld ? longPlan.withheld : `${longPlan.rate.bales} bales in the heaviest 14 days`)

  console.log('\nBlock 66 — the table as it came out (want · got):')
  for (const t of table) console.log(t)
}

// ─── Block 67 — the first minute: two numbers, no account ─────────────────────
// Today pushed to Dec 20, 2026 (the phone's own calendar day). firstMinute does no
// arithmetic of its own — it hands a count and a no-bunch usual to the functions
// above — so these lock the words, the day rule and the edges.
{
  const D = '2026-12-20'
  const table: string[] = []
  const row = (name: string, want: string, got: string | null) => {
    table.push(`  ${got === want ? 'ok ' : 'RED'}  ${name.padEnd(46)} want "${want}" · got "${got ?? '(no answer line)'}"`)
    check(`67: ${name}`, got === want, `"${got ?? '(no answer line)'}"`)
  }
  const a = firstMinute({ onHand: 679, perDay: 7, turnout: null }, D)
  row('679 on hand, 7 a day', 'Runs out around Sat, Mar 27, 2027.', a?.line ?? null)
  check('67: 679 ÷ 7 = 97 whole days from Dec 20 → 2027-03-27, and no turnout line without a turnout day', a?.date === '2027-03-27' && a.turnoutLine === null && daysBetween(D, a.date) === Math.floor(679 / 7), `${a?.date} · ${a?.date ? daysBetween(D, a.date) : '?'} days`)
  check('67: the quiet line says the rate', a?.quiet === 'At 7 bales a day, every day. Change a number and it changes.', `"${a?.quiet}"`)

  const t = firstMinute({ onHand: 679, perDay: 7, turnout: '2027-05-15' }, D)
  row('679, 7 a day, turnout May 15, 2027', 'About 343 bales short of turnout on May 15.', t?.turnoutLine ?? null)
  check('67: the turnout day rule is planToTurnout\'s own — Dec 20 to May 15 is 146 days (today is fed, the turnout day is not), 146 × 7 = 1,022 needed, 1,022 − 679 = 343 short', t?.turnout?.days === 146 && t.turnout.needed === 1022 && t.turnout.short === 343 && t.line === 'Runs out around Sat, Mar 27, 2027.', `${t?.turnout?.days} days · ${t?.turnout?.needed} needed · ${t?.turnout?.short} short`)

  const s = firstMinute({ onHand: 1100, perDay: 7, turnout: '2027-05-15' }, D)
  row('1,100 on hand, 7 a day, turnout May 15', 'About 78 bales to spare at turnout on May 15.', s?.turnoutLine ?? null)
  check('67: 1,100 − 1,022 = 78 to spare, by the same rule', s?.turnout?.spare === 78 && s.turnout.needed === 1022, `${s?.turnout?.spare} to spare of ${s?.turnout?.needed} needed`)

  const y = firstMinute({ onHand: 3000, perDay: 7, turnout: null }, D)
  row('3,000 on hand, 7 a day', MORE_THAN_A_YEAR, y?.line ?? null)
  check('67: past 400 days there is no date at all (58b\'s cap, MAX_RUNOUT_DAYS)', !!y && y.date === null && Math.floor(3000 / 7) > MAX_RUNOUT_DAYS, `date ${y?.date ?? 'none'} · ${Math.floor(3000 / 7)} days`)

  const none = [firstMinute({ onHand: 679, perDay: 0, turnout: null }, D), firstMinute({ onHand: 679, perDay: null, turnout: null }, D), firstMinute({ onHand: 0, perDay: 7, turnout: null }, D), firstMinute({ onHand: null, perDay: 7, turnout: '2027-05-15' }, D)]
  table.push(`  ${none.every(n => n === null) ? 'ok ' : 'RED'}  ${'679 on hand, 0 a day / blank'.padEnd(46)} want no answer line · got ${none.every(n => n === null) ? 'no answer line' : JSON.stringify(none)}`)
  check('67: a blank or a zero in either box gives no answer line — never a zero, never "0 days"', none.every(n => n === null), none.map(n => (n === null ? 'none' : n.line)).join(' · '))

  // 11:30 at night on Dec 20, on the phone's own clock: still Dec 20, still Mar 27.
  const late = phoneDay(new Date(2026, 11, 20, 23, 30))
  const l = firstMinute({ onHand: 679, perDay: 7, turnout: null }, late)
  row('read at 11:30 at night on Dec 20', 'Runs out around Sat, Mar 27, 2027.', l?.line ?? null)
  check('67: the phone\'s own calendar day at 11:30 PM is Dec 20, and a minute past midnight is Dec 21 (Mar 28)', late === D && phoneDay(new Date(2026, 11, 21, 0, 1)) === '2026-12-21' && firstMinute({ onHand: 679, perDay: 7, turnout: null }, '2026-12-21')?.date === '2027-03-28', `${late} → ${l?.date}`)

  // The edges the order names without a number.
  const even = [1022, 1029, 1015].map(n => firstMinute({ onHand: n, perDay: 7, turnout: '2027-05-15' }, D)?.turnoutLine)
  check('67: within one day\'s feeding either way is "nothing to spare" (1,022, 1,029 and 1,015 against 1,022 needed)', even.every(e => e === 'That gets you to turnout on May 15, with nothing to spare.'), even.join(' · '))
  const just = [firstMinute({ onHand: 1030, perDay: 7, turnout: '2027-05-15' }, D)?.turnoutLine, firstMinute({ onHand: 1014, perDay: 7, turnout: '2027-05-15' }, D)?.turnoutLine]
  check('67: one bale past a day\'s feeding it says the number again — and one bale is "bale"', just[0] === 'About 8 bales to spare at turnout on May 15.' && just[1] === 'About 8 bales short of turnout on May 15.' && firstMinute({ onHand: 1, perDay: 1, turnout: null }, D)?.quiet === 'At 1 bale a day, every day. Change a number and it changes.', just.join(' · '))
  const past = [firstMinute({ onHand: 679, perDay: 7, turnout: D }, D), firstMinute({ onHand: 679, perDay: 7, turnout: '2026-05-15' }, D)]
  check('67: a turnout day that is today or already past is ignored — the run-out line stands and nothing is said about turnout', past.every(p => p?.turnoutLine === null && p.turnout === null && p.line === 'Runs out around Sat, Mar 27, 2027.'), past.map(p => p?.turnoutLine ?? 'no turnout line').join(' · '))
  check('67: more than a year of hay still answers the turnout day he typed', firstMinute({ onHand: 3000, perDay: 7, turnout: '2027-05-15' }, D)?.turnoutLine === 'About 1,978 bales to spare at turnout on May 15.', `${firstMinute({ onHand: 3000, perDay: 7, turnout: '2027-05-15' }, D)?.turnoutLine}`)

  // What "Save this to my ranch" puts on a new ranch, read the way the hay page reads it at 9:14 that morning:
  // a count of 679 made then, a no-bunch usual of 7 from today, the turnout day. Same date, same plan.
  const now = new Date('2026-12-20T16:14:00Z').getTime()
  const C: HayEntry = count('c67', D, '2026-12-20T16:14:00Z', 679)
  const U: UsualRow = { id: 'u67', lotId: null, bales: 7, every: 1, from: D, setAt: '2026-12-20T16:14:01Z', headAt: null }
  const usual = readUsual({ rows: [U], oks: [], turnouts: ['2027-05-15'], lots: [], recorded: [C], skips: [] }, now)
  const sum = summarizeHay([C], now, recentFeeding([C], now), usual)
  const plan = planToTurnout({ turnout: '2027-05-15', onHand: sum.onHand, feeding: [], usual }, now)
  check('67: the hay page on the new ranch says the date he saw signed out — 679 on hand, at the usual, 2027-03-27, 343 short', sum.onHand?.bales === 679 && sum.runOut.date === t?.date && !!sum.runOut.date && sum.runOut.basis.byUsual === true && !plan.withheld && plan.expected.short === t?.turnout?.short && plan.expected.days === 146, `hay page ${sum.runOut.date} · signed out ${t?.date} · ${plan.withheld ? plan.withheld : plan.expected.short} short`)

  console.log('\nBlock 67 — the table as it came out (want · got):')
  for (const r of table) console.log(r)
}

console.log(failures === 0 ? '\nhay-ledger-harness: all checks pass' : `\nhay-ledger-harness: ${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
