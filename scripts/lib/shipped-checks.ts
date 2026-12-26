// ─── Fast tier, section 28 — "You asked for this. It's in." (Block 56C) ──────
// On its own SMOKE-FAST ranch: water that is Dry, a feeding from yesterday, and
// two messages PK "shipped" — the older with words, the newer a thumb alone.
// The feedback rows are made here directly and deleted here; nothing is sent
// through Tell PK, so this section sends no mail. Every string is read as
// PAINTED (innerText of a visible element) and pinned to the order's own words,
// written out below and not borrowed from the app.
//
//   a. at 320 and 390 the four lines read exactly as written — PK's note at its
//      full 140 characters and the "You wrote" line cut at 80 — with only the
//      older message showing, no sideways scroll, nothing cut off, a 48 px
//      button, the line in the page above the feeding rows (not in the floating
//      slot at the bottom, which is Undo's);
//   b. with the line showing at its longest, the water row and the whole line
//      are on the first screen at 320 and 390; the feeding rows sit right under
//      it, and how far down that puts them is printed every run. With the line
//      gone, the first feeding row is whole on the first screen at 320 again;
//   c. Got it removes the line, the next does not come up at once, a reload does
//      not bring the first back, and the mark is on the row;
//   d. the next open shows the thumb-only message with no "You wrote" line;
//   e. with no signal Got it still takes the line away, the phone remembers,
//      nothing goes in the outbox, and the mark lands at the next open;
//   f. signed out: nothing, and nothing asked.

import type { Browser, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { madeRanch } from './ranch-sweep'

export const SHIPPED_EMAIL = 'smoke-fast-shipped@dryline.farm'
/** Every feedback row this section makes carries this in `url`, so a crash's leftovers can be swept by it. */
export const SHIPPED_MARK = 'SMOKE-FAST 56C'

// The order's words, written out. The app's own constants are NOT imported here.
const TITLE = "You asked for this. It's in."
const GOT_IT = 'Got it'
const WORDS = 'SMOKE-FAST the gate count is off by one after I split a bunch in the corral, and I have to fix it by hand every time'
const WROTE = 'You wrote: "SMOKE-FAST the gate count is off by one after I split a bunch in the corral, and…"'
const NOTE = 'A split now carries its own count: split a bunch at the gate and both halves show the right head on Today, on Cattle and on the record. - PK'
const NOTE_2 = 'The thumb is counted.'
const SEEN_KEY = 'dryline_shipped_seen_v1'

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
}

export async function shippedChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const RANCH = `${PREFIX} shipped ranch`
  const txt = async (pg: Page, sel: string) => (await pg.locator(sel).first().isVisible().catch(() => false)) ? ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim() : ''
  const made: number[] = []
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'America/Denver', serviceWorkers: 'block', extraHTTPHeaders: HDR })
  const pg = await ctx.newPage()
  try {
    // ── the fixture: its own person and ranch, water that is Dry, a feeding from yesterday, two shipped messages ──
    let uid = '', seedErr = ''
    {
      const { data: created, error } = await admin.auth.admin.createUser({ email: SHIPPED_EMAIL, email_confirm: true, user_metadata: { smoke: true } })
      uid = created?.user?.id ?? ''
      seedErr = error?.message ?? ''
    }
    let older = 0, newer = 0
    if (uid) {
      await admin.from('profiles').upsert({ id: uid, email: SHIPPED_EMAIL, home_county_fips: '30069' })
      const { data: r, error: rErr } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
      const ranch = (r as { id: string } | null)?.id ?? ''
      madeRanch(ranch)
      const lot = randomUUID(), now = Date.now()
      const steps: { error: { message: string } | null }[] = []
      if (ranch) {
        steps.push(await admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
        const { data: place, error: pErr } = await admin.from('places').insert({ user_id: uid, ranch_id: ranch, name: `${PREFIX} tank`, kind: 'water' }).select('id').single()
        steps.push({ error: pErr })
        const placeId = (place as { id: string } | null)?.id ?? null
        steps.push(await admin.from('herd_lots').insert({ id: lot, ranch_id: ranch, class: 'cows', name: `${PREFIX} cows`, head_count: 120, avg_weight: 1300, weight_unit: 'lb', created_by: uid, updated_by: uid }))
        steps.push(await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: ranch, type: 'head_count_set', ts: new Date(now - 30 * 3_600_000).toISOString(), schema_version: 1, payload: { lot_id: lot, reason: 'created', source: 'manual', head_after: 120, head_before: null, schema_version: 1 } }))
        steps.push(await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: ranch, device_id: null, type: 'hay_fed', ts: new Date(now - 26 * 3_600_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, bales: 4, herd_lot_id: lot, place_id: null } }))
        if (placeId) steps.push(await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: ranch, device_id: null, type: 'water_check', ts: new Date(now - 3 * 3_600_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, place_id: placeId, state: 'dry' } }))
        const row = { user_id: uid, ranch_id: ranch, page_path: '/today', url: SHIPPED_MARK }
        const f1 = await admin.from('feedback').insert({ ...row, message: WORDS, shipped_at: new Date(now - 2 * 3_600_000).toISOString(), shipped_note: NOTE }).select('id').single()
        const f2 = await admin.from('feedback').insert({ ...row, sentiment: 'positive', message: null, shipped_at: new Date(now - 3_600_000).toISOString(), shipped_note: NOTE_2 }).select('id').single()
        older = Number((f1.data as { id?: number } | null)?.id ?? 0); newer = Number((f2.data as { id?: number } | null)?.id ?? 0)
        if (older) made.push(older)
        if (newer) made.push(newer)
        steps.push({ error: f1.error }, { error: f2.error })
      }
      seedErr = [seedErr, rErr?.message, ...steps.map(s => s.error?.message)].filter(Boolean).join(' · ')
    }
    const seenAt = async (id: number) => ((await admin.from('feedback').select('shipped_seen_at').eq('id', id).maybeSingle()).data as { shipped_seen_at: string | null } | null)?.shipped_seen_at ?? null
    const lands = async (id: number, ms = 15_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await seenAt(id)) return true; await pg.waitForTimeout(400) } return false }

    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: SHIPPED_EMAIL })
    await pg.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await pg.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
    const whose = async () => ((await pg.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => pg.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
    const mine = (r: string) => r.includes(RANCH) && older > 0 && newer > 0
    const notMine = (r: string) => `could not confirm the ranch or its fixture (header says "${r}"${seedErr ? `; fixture: ${seedErr.slice(0, 140)}` : ''}) — nothing read`
    /** Open Today and wait for the feeding rows, then for the line (or for the read to have come back without one). */
    const today = async (expectLine: boolean) => {
      const answered = pg.waitForResponse(r => new URL(r.url()).pathname === '/api/feedback/shipped' && r.request().method() === 'GET', { timeout: 30_000 }).then(r => r.status()).catch(() => 0)
      await pg.goto('/today', { waitUntil: 'domcontentloaded' })
      const r = await whose()
      await pg.locator('[data-audit="feeding-card"]').waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
      const status = await answered
      if (expectLine) await pg.locator('[data-audit="shipped-line"]').waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
      else await pg.waitForTimeout(1_200)
      return { ranch: r, status }
    }
    const READ = `(function(){
      var q = function(s){ return document.querySelector(s) };
      var line = q('[data-audit="shipped-line"]');
      if (!line) return null;
      var box = function(e){ if (!e) return null; var b = e.getBoundingClientRect(); return { top: Math.round(b.top + window.scrollY), bottom: Math.round(b.bottom + window.scrollY), right: Math.round(b.right), h: Math.round(b.height) } };
      var parts = ['shipped-title','shipped-note','shipped-wrote','shipped-got-it'].map(function(a){ return line.querySelector('[data-audit="' + a + '"]') }).filter(Boolean);
      var floating = false; for (var e = line; e && e !== document.body; e = e.parentElement) { var p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') floating = true }
      var bar = q('[data-audit="bottom-bar"]') || q('nav.fixed.bottom-0');
      var row = q('[data-audit="feeding-card"] [data-audit="usual-row"], [data-audit="feeding-card"] [data-audit="repeat-row"]');
      return {
        ids: Array.from(document.querySelectorAll('[data-audit="shipped-line"]')).map(function(l){ return l.getAttribute('data-id') }),
        order: Array.from(line.querySelectorAll('[data-audit]')).map(function(e){ return e.getAttribute('data-audit') }),
        shouted: parts.filter(function(e){ return getComputedStyle(e).textTransform !== 'none' }).length,
        clipped: parts.filter(function(e){ return e.scrollWidth > e.clientWidth + 1 }).length,
        right: Math.max.apply(null, parts.map(function(e){ return Math.round(e.getBoundingClientRect().right) })),
        over: document.documentElement.scrollWidth - window.innerWidth, width: window.innerWidth, floating: floating,
        line: box(line), button: box(line.querySelector('[data-audit="shipped-got-it"]')),
        water: box(q('[data-audit="water-row"]')), place: box(q('[data-audit="morning-place"], [data-audit="morning-place-empty"]')),
        feeding: box(q('[data-audit="feeding-card"]')), row: box(row), title: box(row ? row.querySelector('[data-audit="usual-title"], .font-fraunces') : null), act: box(row ? row.querySelector('button, a[data-audit="repeat-now"]') : null),
        weather: box(q('[data-audit="morning-weather"]')),
        visible: bar ? Math.round(bar.getBoundingClientRect().top) : window.innerHeight, scrollY: Math.round(window.scrollY)
      };
    })()`
    type Box = { top: number; bottom: number; right: number; h: number } | null
    type Read = { ids: (string | null)[]; order: (string | null)[]; shouted: number; clipped: number; right: number; over: number; width: number; floating: boolean; line: Box; button: Box; water: Box; place: Box; feeding: Box; row: Box; title: Box; act: Box; weather: Box; visible: number; scrollY: number } | null

    // ── a + b — the four lines as painted, at 390 and 320 ──
    {
      const wrong: string[] = []
      let r = ''
      const off: string[] = [], fold: string[] = []
      for (const [w, h] of [[390, 844], [320, 844]] as const) {
        await pg.setViewportSize({ width: w, height: h })
        const o = await today(true)
        r = o.ranch
        const title = await txt(pg, '[data-audit="shipped-title"]'), note = await txt(pg, '[data-audit="shipped-note"]'), wrote = await txt(pg, '[data-audit="shipped-wrote"]'), button = await txt(pg, '[data-audit="shipped-got-it"]')
        const m = await pg.evaluate(READ).catch(() => null) as Read
        if (!m) { wrong.push(`${w}: no line on Today (the read answered ${o.status || 'nothing'})`); continue }
        if (title !== TITLE) wrong.push(`${w}: the first line reads "${title}"`)
        if (note !== NOTE) wrong.push(`${w}: the note reads "${note}"`)
        if (wrote !== WROTE) wrong.push(`${w}: the third line reads "${wrote}"`)
        if (button !== GOT_IT) wrong.push(`${w}: the button reads "${button}"`)
        if (m.order.join(' ') !== 'shipped-title shipped-note shipped-wrote shipped-got-it') wrong.push(`${w}: the lines are in the order ${m.order.join(', ')}`)
        if (m.shouted) wrong.push(`${w}: ${m.shouted} line(s) painted through a text transform`)
        if (m.ids.length !== 1 || m.ids[0] !== String(older)) wrong.push(`${w}: showing ${m.ids.length} line(s) (${m.ids.join(', ')}), wanted the older one alone (${older})`)
        if (m.width !== w) wrong.push(`${w}: the page is ${m.width} wide`)
        if (m.over > 1 || m.clipped || m.right > w) wrong.push(`${w}: ${m.over} px of sideways scroll, ${m.clipped} line(s) cut off, the furthest reaches ${m.right}`)
        if (!m.button || m.button.h < 48) wrong.push(`${w}: Got it is ${m.button?.h ?? 0} px tall`)
        if (m.floating) wrong.push(`${w}: the line floats — it is in the slot at the bottom, which is Undo's`)
        if (!m.line || !m.feeding || m.line.bottom > m.feeding.top) wrong.push(`${w}: the line is not above the feeding rows (line ends ${m.line?.bottom}, feeding starts ${m.feeding?.top})`)
        if (m.line && m.weather && m.weather.top < m.line.top) wrong.push(`${w}: weather sits above the line`)
        // The first screen is what is above the tab bar before any scroll. What must hold with the line showing: the
        // water row is not moved off it, and the whole line — Got it included — is on it, so it is read and closed
        // with no scroll. The line is directly above the feeding rows, so it pushes them down by its own height;
        // how far is printed, never hidden (the note here is the longest PK can write).
        const act = m.act ?? m.row
        if (m.scrollY !== 0 || !m.water || !m.line || m.water.bottom > m.visible || m.line.bottom > m.visible) off.push(`${w}: water row ends ${m.water?.bottom ?? 'NOT PAINTED'}, the line ends ${m.line?.bottom}, the first screen ends ${m.visible}`)
        if (!m.row || !act) off.push(`${w}: no feeding row painted`)
        fold.push(`${w} × ${h}: first screen ends ${m.visible} · water row ends ${m.water?.bottom} · the line ${m.line?.top}–${m.line?.bottom} (${m.line?.h} px) · first feeding row starts ${m.row?.top}, its button ends ${act?.bottom} (${act && act.bottom > m.visible ? `${act.bottom - m.visible} px below the first screen while the line shows` : 'on the first screen'})`)
      }
      record('56C: with the line showing at its longest, the water row and the whole line — Got it included — are on the first screen at 320 and 390 (the feeding rows sit right under it; how far down is in the detail)',
        mine(r) && off.length === 0, !mine(r) ? notMine(r) : off.length ? off.join(' · ') : fold.join(' | '))
      record('56C: the line reads exactly "You asked for this. It\'s in." / PK\'s note / You wrote: "<his first 80 characters>…" / Got it at 390 and 320 — only the older of two, whole, nothing cut off, in the page above the feeding rows',
        mine(r) && wrong.length === 0, !mine(r) ? notMine(r) : wrong.length ? wrong.join(' · ') : `both widths · "${TITLE}" · note ${[...NOTE].length} characters · "${WROTE}"`)
    }

    // ── c — Got it: the line goes, the next does not come up at once, a reload does not bring it back ──
    {
      await pg.setViewportSize({ width: 390, height: 844 })
      const o = await today(true)
      const before = await pg.locator('[data-audit="shipped-line"]').first().getAttribute('data-id').catch(() => null)
      await pg.locator('[data-audit="shipped-got-it"]').first().click({ timeout: 8_000 }).catch(() => {})
      await pg.waitForTimeout(1_500)
      const atOnce = await pg.locator('[data-audit="shipped-line"]').count()
      const landed = await lands(older)
      const undo = await pg.locator('[data-audit="undo-strip"], [data-audit="undo-layer"] button').count()
      const o2 = await today(true)
      const after = await pg.locator('[data-audit="shipped-line"]').first().getAttribute('data-id').catch(() => null)
      record('56C: Got it removes the line, the next one does not come up at once, the mark is on his message, no Undo is offered, and a reload does not bring it back',
        mine(o.ranch) && mine(o2.ranch) && before === String(older) && atOnce === 0 && landed && undo === 0 && after !== String(older) && (await seenAt(newer)) === null,
        !mine(o.ranch) ? notMine(o.ranch) : `showing before ${before} (the older is ${older}) · lines right after the tap ${atOnce} · mark ${landed ? 'on the row' : 'NEVER LANDED'} · Undo offered ${undo} · after a reload showing ${after ?? 'nothing'} · the newer one's mark ${(await seenAt(newer)) ?? 'none'}`)

      // ── d — the next open: the thumb-only message, with no "You wrote" line ──
      const title = await txt(pg, '[data-audit="shipped-title"]'), note = await txt(pg, '[data-audit="shipped-note"]'), button = await txt(pg, '[data-audit="shipped-got-it"]')
      const wroteCount = await pg.locator('[data-audit="shipped-wrote"]').count()
      const whole = await txt(pg, '[data-audit="shipped-line"]')
      record('56C: the next open shows the next message — a thumb with no words — as three lines, with no "You wrote" line',
        mine(o2.ranch) && after === String(newer) && title === TITLE && note === NOTE_2 && button === GOT_IT && wroteCount === 0 && !/You wrote/.test(whole),
        !mine(o2.ranch) ? notMine(o2.ranch) : `showing ${after} (the newer is ${newer}) · "${title}" / "${note}" / [${button}] · "You wrote" lines ${wroteCount} · whole: "${whole}"`)
    }

    // ── e — no signal: the line still goes, the phone remembers, nothing goes in the outbox, the mark lands at the next open ──
    {
      await ctx.setOffline(true)
      await pg.locator('[data-audit="shipped-got-it"]').first().click({ timeout: 8_000 }).catch(() => {})
      await pg.waitForTimeout(1_200)
      const gone = await pg.locator('[data-audit="shipped-line"]').count()
      const kept = await pg.evaluate(`(function(){ try { return { seen: JSON.parse(localStorage.getItem('${SEEN_KEY}') || '[]'), outbox: JSON.parse(localStorage.getItem('dryline_outbox_v1') || '[]').length } } catch (e) { return { seen: [], outbox: -1 } } })()`).catch(() => ({ seen: [], outbox: -1 })) as { seen: number[]; outbox: number }
      const waiting = await pg.locator('[data-audit="waiting-line"]').count()
      const notYet = await seenAt(newer)
      await ctx.setOffline(false)
      await pg.setViewportSize({ width: 320, height: 844 })
      const o = await today(false)
      const landed = await lands(newer)
      const back = await pg.locator('[data-audit="shipped-line"]').count()
      const emptied = await pg.evaluate(`(function(){ try { return JSON.parse(localStorage.getItem('${SEEN_KEY}') || '[]').length } catch (e) { return -1 } })()`).catch(() => -1) as number
      record('56C: with no signal, Got it still takes the line away and the phone remembers it — not in the outbox, no waiting line — and the mark lands at the next open with signal',
        mine(o.ranch) && gone === 0 && kept.seen.length === 1 && kept.seen[0] === newer && kept.outbox === 0 && waiting === 0 && notYet === null && landed && back === 0 && emptied === 0,
        !mine(o.ranch) ? notMine(o.ranch) : `lines after the tap ${gone} · the phone kept ${JSON.stringify(kept.seen)} (wanted [${newer}]) · outbox ${kept.outbox} · waiting line ${waiting} · mark while off ${notYet ?? 'none'} · after the next open: mark ${landed ? 'on the row' : 'NEVER LANDED'}, lines ${back}, still kept ${emptied}`)
    }

    // ── b, the other half — with nothing left to show, the first feeding row is whole on the first screen at 320 again ──
    {
      const m = await pg.evaluate(`(function(){
        var q = function(s){ return document.querySelector(s) };
        var row = q('[data-audit="feeding-card"] [data-audit="usual-row"], [data-audit="feeding-card"] [data-audit="repeat-row"]');
        var act = row ? row.querySelector('button, a[data-audit="repeat-now"]') : null, water = q('[data-audit="water-row"]');
        var bar = q('[data-audit="bottom-bar"]') || q('nav.fixed.bottom-0');
        var end = function(e){ return e ? Math.round(e.getBoundingClientRect().bottom + window.scrollY) : null };
        return { width: window.innerWidth, lines: document.querySelectorAll('[data-audit="shipped-line"]').length, water: end(water), act: end(act), visible: bar ? Math.round(bar.getBoundingClientRect().top) : window.innerHeight, scrollY: Math.round(window.scrollY) };
      })()`).catch(() => null) as { width: number; lines: number; water: number | null; act: number | null; visible: number; scrollY: number } | null
      const r = await whose()
      record('56C: once Got it is tapped the line holds no space — at 320 the water row and the first feeding row, down to its button, are on the first screen',
        mine(r) && !!m && m.width === 320 && m.lines === 0 && m.scrollY === 0 && m.water != null && m.act != null && m.water <= m.visible && m.act <= m.visible,
        !mine(r) ? notMine(r) : m ? `width ${m.width} · lines ${m.lines} · first screen ends ${m.visible} · water row ends ${m.water ?? 'NOT PAINTED'} · the first feeding row's button ends ${m.act ?? 'NOT PAINTED'}` : 'nothing measured')
      await pg.setViewportSize({ width: 390, height: 844 })
    }

    // ── f — signed out: nothing, and nothing asked ──
    {
      const oc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', serviceWorkers: 'block', extraHTTPHeaders: HDR })
      const op = await oc.newPage()
      let asked = 0
      op.on('request', r => { try { if (new URL(r.url()).pathname === '/api/feedback/shipped') asked++ } catch { /* not a url */ } })
      const res = await op.goto('/today', { waitUntil: 'domcontentloaded' }).catch(() => null)
      await op.locator('main').first().waitFor({ timeout: 25_000 }).catch(() => {})
      await op.waitForTimeout(2_500)
      const account = await op.locator('header [data-audit="account-button"]').count()
      const lines = await op.locator('[data-audit="shipped-line"]').count()
      record('56C: signed out, Today paints no line and asks for none',
        !!res && res.status() < 400 && account === 0 && lines === 0 && asked === 0, `status ${res?.status() ?? 'no answer'} · signed in ${account ? 'YES — not a signed-out page' : 'no'} · lines ${lines} · requests for shipped messages ${asked}`)
      await oc.close()
    }
  } finally {
    if (made.length) await admin.from('feedback').delete().in('id', made)
    await ctx.close().catch(() => {})
  }
}
