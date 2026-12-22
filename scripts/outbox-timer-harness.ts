
// ─── The outbox timer harness ────────────────────────────────────────────────
//
// One timer answers for every record on the phone. PK's ruling (2026-12-22): a
// wake or a finished flush during a record's hold never pushes its send back,
// and the 20-second retry is only for when nothing is in a hold.
//
// The real lib/outbox, with its real wake wiring, on a clock this file turns by
// hand. Timing is exact here to the millisecond; the browser says the same in
// seconds, against a deploy (scripts/lib/outbox-timer-checks.ts, ONLY=outbox).
//
//   npx tsx scripts/outbox-timer-harness.ts
//
// Self-checking, nonzero exit on any failure.

import * as React from 'react'
import { suiteIdentity } from './lib/suite-guard'

const realImmediate = setImmediate
let failures = 0
const check = (name: string, ok: boolean, detail: string) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} — ${detail}`)
  if (!ok) failures++
}

// ── The clock ────────────────────────────────────────────────────────────────
let now = 1_800_000_000_000
let seq = 0
let early = 0   // how many ms before its time a timer fires (a browser may round down)
const timers = new Map<number, { at: number; fn: () => void }>()
const g = globalThis as unknown as Record<string, unknown>
const settle = () => new Promise<void>(r => realImmediate(() => realImmediate(() => r())))
async function advance(ms: number): Promise<void> {
  const end = now + ms
  for (;;) {
    await settle()
    const due = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0]
    if (!due) break
    timers.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn()
  }
  now = end
  await settle()
}

// ── The phone ────────────────────────────────────────────────────────────────
const shelf = new Map<string, string>()
const heard: Record<string, ((e: unknown) => void)[]> = {}
const listen = { addEventListener: (k: string, f: (e: unknown) => void) => { (heard[k] ??= []).push(f) }, removeEventListener: () => {} }
let signal = true          // what the phone believes
let ranchAnswers = true    // whether a send gets through when it does
let latency = 300
let looks = 0              // the outbox reads onLine once per flush attempt, and nothing else here does
const sends: { id: string; at: number; ok: boolean }[] = []

const DateReal = Date
class FakeDate extends DateReal { constructor(...a: unknown[]) { super(...((a.length ? a : [now]) as [number])) } static now() { return now } }
Object.assign(g, {
  Date: FakeDate,
  localStorage: { getItem: (k: string) => shelf.get(k) ?? null, setItem: (k: string, v: string) => { shelf.set(k, v) }, removeItem: (k: string) => { shelf.delete(k) } },
  window: listen, document: { ...listen, visibilityState: 'visible', cookie: '' },
  setTimeout: (fn: () => void, ms = 0) => { const id = ++seq; timers.set(id, { at: now + Math.max(0, ms - (ms > 1 ? early : 0)), fn }); return id },
  clearTimeout: (id: number) => { timers.delete(id) },
  fetch: (_url: string, init: { body: string }) => new Promise((res, rej) => {
    const s = { id: (JSON.parse(init.body) as { id: string }).id, at: now, ok: false }
    sends.push(s)
    const through = signal && ranchAnswers
    ;(g.setTimeout as (f: () => void, ms: number) => void)(() => {
      if (!through) { rej(new Error('no signal')); return }
      s.ok = true; res({ ok: true, status: 200, json: async () => ({ event: { id: s.id } }) })
    }, latency)
  }),
})
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get onLine() { looks++; return signal } } })
const wakes = { focus: () => heard.focus.forEach(f => f({})), visible: () => heard.visibilitychange.forEach(f => f({})), online: () => heard.online.forEach(f => f({})) }

const HOLD = 10_000
const LATE = 2_000

async function main() {
  const box = await import('../lib/outbox')
  // The wiring runs when a screen first watches the outbox. No screen here, so React's hook is stood in for.
  const cjs = ((React as unknown as { default?: object }).default ?? React) as { useSyncExternalStore: unknown }
  cjs.useSyncExternalStore = (sub: (l: () => void) => void, get: () => unknown) => { sub(() => {}); return get() }
  box.useOutbox()
  const wired = ['focus', 'online', 'visibilitychange'].every(k => (heard[k] ?? []).length === 1)
  check('the phone is wired: focus, visible and online each wake the real outbox', wired, Object.entries(heard).map(([k, v]) => `${k} ${v.length}`).join(' · '))
  if (!wired) return

  let n = 0
  const save = (hold = HOLD) => { const id = `r${++n}`; box.enqueue({ id, type: 'hay_fed', bales: n }, `Fed ${n}`, hold); return { id, at: now } }
  const fresh = () => { box.clearOutbox(); timers.clear(); sends.length = 0; looks = 0; signal = true; ranchAnswers = true; latency = 300; early = 0 }
  const after = (r: { id: string; at: number }) => sends.filter(s => s.id === r.id).map(s => (s.at - r.at) / 1000)
  const state = (r: { id: string }) => box.getOutbox().find(i => i.id === r.id)?.state ?? 'gone'

  // 1 — wakes in the hold
  for (const [name, at] of [['no wake', []], ['a wake at 2 s', [2_000]], ['a wake at 9 s', [9_000]], ['wakes at 2 s and 9 s', [2_000, 9_000]], ['a wake every half second', Array.from({ length: 19 }, (_, i) => (i + 1) * 500)], ['a wake 1 ms before the hold ends', [9_999]]] as [string, number[]][]) {
    for (const how of ['focus', 'visible', 'online'] as const) {
      fresh(); const r = save()
      for (const t of at) { await advance(r.at + t - now); wakes[how]() }
      await advance(r.at + 40_000 - now)
      const got = after(r)
      if (how === 'focus' || got.length !== 1 || got[0] < 10 || got[0] > 12) check(`1. ${name} (${how}): the send starts between 10 s and 12 s, once`, got.length === 1 && got[0] >= 10 && got[0] <= 12 && state(r) === 'synced', `started at ${got.join(', ') || 'never'} s · ${state(r)}`)
    }
  }
  { fresh(); early = 1; const r = save(); await advance(40_000)
    check('1. a phone whose timer fires a millisecond early still sends at 10 s, not after the retry', after(r)[0] === 10 && after(r).length === 1, `started at ${after(r).join(', ')} s`) }

  // 2 — never early, and Undo in the hold sends nothing
  { fresh(); const r = save()
    for (let t = 500; t < 10_000; t += 500) { await advance(500); wakes.focus() }
    await advance(499); const before = sends.length
    const took = box.cancel(r.id); await advance(60_000)
    check('2. Undo at 9.999 s, after 19 wakes, takes the record back and nothing is ever sent', took && before === 0 && sends.length === 0 && state(r) === 'gone', `taken back ${took} · sends ${sends.length} · ${state(r)}`) }
  { fresh(); const a = save(); await advance(3_000); const b = save(); await advance(1_000); const took = box.cancel(a.id); await advance(60_000)
    check('2. taking the first back leaves the second on its own hold', took && after(a).length === 0 && after(b)[0] >= 10 && after(b)[0] <= 12, `first ${after(a).length} sends · second started at ${after(b).join(', ')} s`) }

  // 3 — never twice
  { fresh(); latency = 4_000; const r = save()
    for (let t = 0; t < 16_000; t += 250) { await advance(250); wakes.focus(); wakes.visible(); wakes.online() }
    await advance(60_000)
    check('3. three wakes every quarter second through the hold and a 4-second send: one send', after(r).length === 1 && state(r) === 'synced', `sends ${after(r).length} · started at ${after(r).join(', ')} s · ${state(r)}`) }

  // 4 — no signal
  { fresh(); signal = false; const r = save(); await advance(60_000)
    const tries = looks
    check('4. no signal, 60 s, one record: the timer does not spin', tries >= 1 && tries <= 4 && sends.length === 0, `${tries} flush attempts in 60 s · ${sends.length} sends`)
    const b = save(), c = save(600)
    await advance(12_000); const waiting = sends.length
    signal = true; const back = now; wakes.online(); await advance(15_000)
    check('4. signal returns: everything waiting sends, once each', waiting === 0 && [r, b, c].every(x => after(x).length === 1 && state(x) === 'synced'), `sent before signal ${waiting} · after it ${sends.map(s => `${s.id} +${((s.at - back) / 1000).toFixed(1)} s`).join(', ')}`) }
  { fresh(); ranchAnswers = false; const r = save(); await advance(60_000)
    const tries = looks
    check('4. a phone that says it has signal and does not (60 s): the same slow tries', tries >= 1 && tries <= 4 && after(r).length === tries && state(r) === 'queued', `${tries} flush attempts, ${after(r).length} sends tried, at ${after(r).map(x => x.toFixed(1)).join(', ')} s`)
    ranchAnswers = true; await advance(20_500)
    check('4. and it goes on the next slow try with no wake at all', state(r) === 'synced', `${state(r)} at ${after(r).at(-1)?.toFixed(1)} s`) }

  // 5 — three saves, three seconds apart
  { fresh(); const rs = [save()]; await advance(3_000); rs.push(save()); await advance(3_000); rs.push(save()); await advance(60_000)
    check('5. three records 3 s apart each start by their own hold plus 2 s, and not before it', rs.every(r => after(r).length === 1 && after(r)[0] >= 10 && after(r)[0] <= 12), rs.map(r => `${after(r).join(', ')} s`).join(' · ')) }
  { fresh(); const a = save(); await advance(1_000); const b = save(600); await advance(60_000)
    check('5. an ordinary save during a hold goes at once and leaves the held one on time', after(b)[0] < 1 && after(a)[0] >= 10 && after(a)[0] <= 12, `ordinary ${after(b).join(', ')} s · held ${after(a).join(', ')} s`) }

  // The clock is put back a year in the middle of a hold: the phone looks again, it does not spin and does not sleep for a year.
  { fresh(); const r = save(); looks = 0; const was = now; timers.clear(); now -= 365 * 86_400_000; wakes.focus(); await advance(60_000)
    check('a phone whose clock jumps back a year does not spin, and sends when the clock is right again', looks <= 5 && sends.length === 0, `${looks} flush attempts in 60 s`)
    now = was + 60_000; for (const t of timers.values()) t.at = Math.min(t.at + 365 * 86_400_000, now + 20_000); await advance(21_000)
    check('…and it is sent, once', after(r).length === 1 && state(r) === 'synced', `sends ${after(r).length} · ${state(r)}`) }

  // Anything, in any order: 400 phones.
  { let seed = 7; const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
    let early_ = 0, late = 0, twice = 0, lost = 0, undone = 0, sentAfterUndo = 0, made = 0, worst = 0
    for (let p = 0; p < 400; p++) {
      fresh(); early = rnd() < 0.3 ? 1 : 0; latency = 50 + Math.floor(rnd() * 900)
      const rs: { id: string; at: number; hold: number; undone?: boolean }[] = []
      for (let k = 0; k < 40; k++) {
        const x = rnd()
        if (x < 0.25 && rs.length < 8) { const hold = rnd() < 0.7 ? HOLD : 600; rs.push({ ...save(hold), hold }) }
        else if (x < 0.75) wakes[(['focus', 'visible', 'online'] as const)[Math.floor(rnd() * 3)]]()
        else if (x < 0.8 && rs.length) { const r = rs[Math.floor(rnd() * rs.length)]; if (now < r.at + r.hold && box.cancel(r.id)) { r.undone = true; undone++ } }
        await advance(Math.floor(rnd() * 1_500))
      }
      await advance(60_000)
      made += rs.length
      for (const r of rs) {
        const s = sends.filter(y => y.id === r.id)
        if (r.undone) { if (s.length) sentAfterUndo++; continue }
        if (!s.length) { lost++; continue }
        if (s.length > 1) twice++
        const over = s[0].at - (r.at + r.hold); worst = Math.max(worst, over)
        if (over < 0) early_++
        // Sends go one at a time, so a record may stand behind the ones ahead of it.
        if (over > LATE + 8 * 1_000) late++
      }
    }
    check('400 phones, saves, wakes and Undos in any order: none early, none twice, none lost, none sent after its Undo', !early_ && !late && !twice && !lost && !sentAfterUndo && made > 1000,
      `${made} records, ${undone} undone · early ${early_} · late ${late} · twice ${twice} · lost ${lost} · sent after Undo ${sentAfterUndo} · longest wait past a hold ${(worst / 1000).toFixed(1)} s`) }
}

main().catch(e => { failures++; console.log('FAIL  the harness ran to the end —', e) }).finally(() => {
  console.log(`\n${failures ? `${failures} FAILURE(S)` : 'all clear'}  —  ${suiteIdentity()}`)
  process.exit(failures ? 1 : 0)
})
