
// ─── The outbox timer, on a phone, against a deploy ──────────────────────────
// Fast tier section 33 (ONLY=outbox), on its own SMOKE-FAST ranch of eleven
// bunches. Every record here is a head count typed on a bunch's card: it has
// the ten-second hold and the real "Undo · Ns" button. PK, 2026-12-22:
//
//   1. a wake at 2 s, a wake at 9 s, and both: the send starts by 12 s;
//   2. never before the hold ends; Undo in the hold sends nothing, ever;
//   3. wakes through the hold and through a slow send: sent once, one row;
//   4. no signal for 60 s: the flush attempts are counted, and stay few; then
//      signal returns and everything waiting sends. The same for a phone that
//      believes it has signal and does not;
//   5. three records 3 s apart each send by their own hold plus 2 s.
//
// Eight phones at once, so it costs one minute and a half and not ten. The
// exact timing, to the millisecond, is scripts/outbox-timer-harness.ts.
// When a record was made is read from the phone's own copy of it; when it was
// sent is the browser's own request; what landed is read from the ranch.

import type { Browser, BrowserContext, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { madeRanch } from './ranch-sweep'

export const OUTBOX_EMAIL = 'smoke-fast-outbox@dryline.farm'

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
}

export async function outboxTimerChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const opts = { baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'America/Denver', serviceWorkers: 'block' as const, extraHTTPHeaders: HDR }
  const open: BrowserContext[] = []
  const errs: string[] = []
  const step = async (what: string, p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) errs.push(`${what}: ${error.message}`) }
  try {
    // ── the ranch: eleven bunches of 40 ──
    const uid = (await admin.auth.admin.createUser({ email: OUTBOX_EMAIL, email_confirm: true, user_metadata: { smoke: true } })).data?.user?.id ?? ''
    if (!uid) errs.push('the owner could not be made')
    const lots = Array.from({ length: 11 }, () => randomUUID())
    let ranch = ''
    if (uid) {
      await step('profile', admin.from('profiles').upsert({ id: uid, email: OUTBOX_EMAIL, home_county_fips: '30069' }))
      const { data, error } = await admin.from('ranches').insert({ name: `${PREFIX} outbox ranch` }).select('id').single()
      if (error) errs.push(`ranch: ${error.message}`)
      ranch = (data as { id: string } | null)?.id ?? ''
      madeRanch(ranch)
    }
    if (ranch) {
      await step('owner', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
      await step('bunches', admin.from('herd_lots').insert(lots.map((id, i) => ({ id, ranch_id: ranch, class: 'cows', name: `${PREFIX} timer ${i + 1}`, head_count: 40, avg_weight: 1100, weight_unit: 'lb', created_by: uid, updated_by: uid }))))
      const ts = new Date(Date.now() - 3_600_000).toISOString()
      await step('anchors', admin.from('events').insert(lots.map(id => ({ id: randomUUID(), user_id: uid, ranch_id: ranch, type: 'head_count_set', ts, schema_version: 1, payload: { lot_id: id, reason: 'created', source: 'manual', head_after: 40, head_before: null, schema_version: 1 } }))))
    }

    // ── one sign-in, shared: two links for one account at once cancel each other ──
    const first = await browser.newContext(opts); open.push(first)
    const p0 = await first.newPage()
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: OUTBOX_EMAIL })
    await p0.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/ranch/cattle`, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await p0.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
    const storageState = await first.storageState()

    interface Phone { ctx: BrowserContext; pg: Page; ready: boolean; sent: { path: string; at: number }[] }
    const phone = async (): Promise<Phone> => {
      const ctx = await browser.newContext({ ...opts, storageState }); open.push(ctx)
      // The outbox reads navigator.onLine once at each flush attempt; counting the reads counts the attempts (anything else that read it would only add to the number).
      await ctx.addInitScript(`(function(){ var d = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine'); window.__looks = 0; Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: function(){ window.__looks++; return d.get.call(this) } }) })()`)
      const pg = await ctx.newPage()
      const sent: Phone['sent'] = []
      pg.on('request', r => { if (r.method() === 'POST' && /\/api\/herd\/lots\/[^/]+\/head$/.test(new URL(r.url()).pathname)) sent.push({ path: new URL(r.url()).pathname, at: Date.now() }) })
      await pg.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.locator(`#lot-${lots[10]} [data-audit="lot-head"]`).waitFor({ state: 'visible', timeout: 40_000 }).catch(() => {})
      await pg.waitForTimeout(1_500)   // hydrated: the number answers a tap
      return { ctx, pg, sent, ready: (await pg.locator('[data-audit="lot-row"]').count()) === 11 }
    }
    interface Item { id: string; state: string; createdAt: number; holdUntil?: number; endpoint?: string }
    const kept = async (p: Phone, lot: string) => ((await p.pg.evaluate(`JSON.parse(localStorage.getItem('dryline_outbox_v1') || '[]')`).catch(() => [])) as Item[]).find(i => (i.endpoint ?? '').includes(lot)) ?? null
    /** Type a new head count on the bunch's card; the moment it was made is the phone's own. */
    const count = async (p: Phone, lot: string, n: number) => {
      const card = p.pg.locator(`#lot-${lot}`)
      await card.locator('[data-audit="lot-head"]').click({ timeout: 10_000 }).catch(() => {})
      await card.locator('[data-audit="lot-head-input"]').fill(String(n), { timeout: 10_000 }).catch(() => {})
      await card.locator('[data-audit="lot-head-input"]').press('Enter', { timeout: 10_000 }).catch(() => {})
      return (await kept(p, lot))?.createdAt ?? 0
    }
    const until = (t: number) => new Promise<void>(r => setTimeout(r, Math.max(0, t - Date.now())))
    const wake = (p: Phone) => p.pg.evaluate(`(function(){ window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')) })()`).catch(() => {})
    const looks = (p: Phone) => p.pg.evaluate('window.__looks').catch(() => -1) as Promise<number>
    const starts = (p: Phone, lot: string, made: number) => p.sent.filter(s => s.path.includes(lot)).map(s => (s.at - made) / 1000)
    const say = (xs: number[]) => xs.length ? `${xs.map(x => x.toFixed(1)).join(', ')} s` : 'never'
    const onTime = (xs: number[]) => xs.length === 1 && xs[0] >= 10 && xs[0] <= 12
    const landed = async (p: Phone, lot: string, ms = 20_000) => { const end = Date.now() + ms; for (;;) { const s = (await kept(p, lot))?.state ?? 'gone'; if (s === 'synced' || Date.now() > end) return s; await p.pg.waitForTimeout(300) } }
    /** Rows on the ranch for this bunch beyond the one it was made with. */
    const rows = async (lot: string) => {
      const { count: n, error } = await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', ranch).eq('type', 'head_count_set').eq('payload->>lot_id', lot)
      return error || n == null ? -1 : n - 1
    }

    const seedErr = errs.join(' · ')
    const run = async (name: string, body: (p: Phone) => Promise<[boolean, string]>) => {
      if (seedErr || !ranch) { record(name, false, `the fixture was not made: ${seedErr.slice(0, 200)} — nothing read`); return }
      try {
        const p = await phone()
        if (!p.ready) { record(name, false, 'the bunches page does not show this ranch\'s eleven bunches — nothing read'); return }
        const [ok, detail] = await body(p)
        record(name, ok, detail)
      } catch (e) { record(name, false, e instanceof Error ? e.message.slice(0, 160) : String(e)) }
    }

    const woken = (what: string, lot: string, at: number[]) => run(`outbox 1: ${what} — the send still starts by 12 s, and not before the 10-second hold ends`, async p => {
      const made = await count(p, lot, 41)
      for (const t of at) { await until(made + t); await wake(p) }
      await until(made + 13_000)
      const s = starts(p, lot, made), st = await landed(p, lot), n = await rows(lot)
      return [made > 0 && onTime(s) && st === 'synced' && n === 1, `send started at ${say(s)} · ${st} · ${n} row on the ranch`]
    })

    await Promise.all([
      woken('a wake at 2 s', lots[0], [2_000]),
      woken('a wake at 9 s', lots[1], [9_000]),
      woken('a wake at 2 s and again at 9 s', lots[2], [2_000, 9_000]),

      run('outbox 2: Undo at 8 s, after eight wakes, takes the record back — nothing is sent then or in the next 30 s, and the ranch has nothing', async p => {
        const lot = lots[3], made = await count(p, lot, 41)
        for (let t = 1; t <= 8; t++) { await until(made + t * 950); await wake(p) }
        const undo = p.pg.locator(`#lot-${lot} [data-audit="lot-head-receipt"] button`).filter({ hasText: /^Undo/ }).first()
        const words = (await undo.innerText({ timeout: 1_500 }).catch(() => '')).trim()
        await undo.click({ timeout: 1_500 }).catch(() => {})
        const at = (Date.now() - made) / 1000, left = await kept(p, lot)
        await until(made + 38_000)
        const n = await rows(lot)
        return [made > 0 && /^Undo · \ds$/.test(words) && at < 10 && !left && p.sent.length === 0 && n === 0, `"${words}" tapped at ${at.toFixed(1)} s · on the phone ${left ? left.state : 'gone'} · sends ${p.sent.length} · rows ${n}`]
      }),

      run('outbox 3: wakes four times a second through the hold and through a four-second send — sent once, one row', async p => {
        const lot = lots[4]
        await p.pg.route(/\/api\/herd\/lots\/[^/]+\/head$/, async r => { await new Promise(res => setTimeout(res, 4_000)); await r.continue().catch(() => {}) })
        const made = await count(p, lot, 41)
        let woke = 0
        while (Date.now() < made + 17_000) { await wake(p); woke++; await p.pg.waitForTimeout(250) }
        const st = await landed(p, lot); await p.pg.waitForTimeout(2_000)
        const s = starts(p, lot, made), n = await rows(lot)
        return [made > 0 && onTime(s) && st === 'synced' && n === 1 && woke > 40, `${woke} wakes · ${s.length} send, started at ${say(s)} · ${st} · ${n} row`]
      }),

      run('outbox 4: no signal for 60 s — the timer does not spin; signal returns and everything waiting sends, once each', async p => {
        const [a, b] = [lots[5], lots[6]]
        await p.ctx.setOffline(true)
        await p.pg.waitForTimeout(500)
        const before = await looks(p)
        const m1 = await count(p, a, 41), m2 = await count(p, b, 41)
        await until(m1 + 60_000)
        const tries = (await looks(p)) - before, early = p.sent.length
        const back = Date.now()
        await p.ctx.setOffline(false)
        const st = [await landed(p, a), await landed(p, b)], took = (Date.now() - back) / 1000
        const n = [await rows(a), await rows(b)]
        return [m1 > 0 && m2 > 0 && tries >= 1 && tries <= 6 && early === 0 && st.every(x => x === 'synced') && n.every(x => x === 1) && p.sent.length === 2, `${tries} flush attempts in 60 s with two records waiting · sent without signal ${early} · signal back: ${st.join(', ')} within ${took.toFixed(1)} s · ${p.sent.length} sends · rows ${n.join(', ')}`]
      }),

      run('outbox 4: a phone that says it has signal and does not, 60 s — the same slow tries, then it goes by itself with no wake', async p => {
        const lot = lots[7], at = /\/api\/herd\/lots\/[^/]+\/head$/
        await p.pg.route(at, r => r.abort())
        const made = await count(p, lot, 41)
        await until(made + 60_000)
        const tries = starts(p, lot, made)
        await p.pg.unroute(at)
        const st = await landed(p, lot, 25_000), n = await rows(lot)
        return [made > 0 && tries.length >= 1 && tries.length <= 4 && tries[0] >= 10 && st === 'synced' && n === 1, `${tries.length} tries in 60 s, at ${say(tries)} · then ${st} · ${n} row`]
      }),

      run('outbox 5: three records made 3 s apart each start by their own hold plus 2 s, and none before its own hold ends', async p => {
        const three = [lots[8], lots[9], lots[10]], made: number[] = []
        for (const lot of three) { if (made.length) await until(made[made.length - 1] + 3_000); made.push(await count(p, lot, 41)) }
        await until(made[2] + 13_000)
        const s = three.map((lot, i) => starts(p, lot, made[i])), st: string[] = [], n: number[] = []
        for (const lot of three) { st.push(await landed(p, lot)); n.push(await rows(lot)) }
        return [made.every(m => m > 0) && s.every(onTime) && st.every(x => x === 'synced') && n.every(x => x === 1), `made ${made.map(m => `+${((m - made[0]) / 1000).toFixed(1)}`).join(', ')} s · each started at ${s.map(say).join(' · ')} of its own · ${st.join(', ')} · rows ${n.join(', ')}`]
      }),
    ])
  } finally {
    await Promise.all(open.map(c => c.close().catch(() => {})))
  }
}
