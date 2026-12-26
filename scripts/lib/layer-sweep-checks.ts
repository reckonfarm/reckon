// ─── Nothing covers anything — the sweep (Block 75) ───────────────────────────
// Fast tier section 32 (ONLY=75), on its own SMOKE-FAST ranch, at 320 and 390.
//
// It walks every page, opens every sheet, menu and pop-up it can reach, and asks
// the browser — never the stylesheet — what is really in front:
//   · the centre and the four corners of every button and field are that control
//     or something inside it (a rounded corner is read just inside its curve);
//   · with a sheet open, the sheet is the top thing across its whole box, and the
//     page behind does not scroll;
//   · nothing is cut by the edge of the screen, the tab bar or the keyboard;
//   · no sideways scroll.
// Each control is brought to the middle of the screen first: a page is allowed to
// pass under the tab bar while it scrolls, not to be stuck there.
//
// Then: no number of its own anywhere under app/ (lib/layers.ts holds the order);
// the calving row under the feeding row on a ranch that has both; the ranch map's
// colours, Key, names and stack marker; the swatch beside every name in the list.
//
// The keyboard is a pretend one: Chromium shows none, so visualViewport is made to
// say what an iPhone's says with 300 px of keys up. The phone's own date wheel and
// select list are drawn by the phone, outside the page: a named gap, every run.

import type { Browser, BrowserContext, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { madeRanch } from './ranch-sweep'

export const LAYERS_EMAIL = 'smoke-fast-layers@dryline.farm'
const INVITED = 'smoke-fast-layers-guest@dryline.farm'

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  gap: (name: string, detail: string) => void
  PREFIX: string
}

const KEYS_PX = 300

// Runs in the page. Returns { n, faults[] } for what is on top now.
const PROBE = String.raw`(function(kb, onlySheet){
  document.querySelectorAll('vercel-live-feedback, nextjs-portal').forEach(function(t){ t.style.display = 'none' });   // the host's own tools, on a preview only
  var W = innerWidth, H = innerHeight - kb, faults = [], n = 0;
  var shown = function(e){
    if (e.closest('.sr-only')) return false;
    if (!e.checkVisibility({ contentVisibilityAuto: true })) return false;   // a closed fold still lays its insides out
    var r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return false;
    var c = getComputedStyle(e); if (c.visibility !== 'visible' || c.pointerEvents === 'none') return false;
    for (var p = e; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0') return false;
    return true;
  };
  var name = function(e){
    if (!e) return 'nothing';
    var a = e.closest('[data-audit]'); var words = (e.innerText || e.getAttribute('aria-label') || e.getAttribute('name') || e.placeholder || '').replace(/\s+/g, ' ').trim().slice(0, 28);
    var z = '', p = e; while (p && p !== document.body) { var v = getComputedStyle(p).zIndex; if (v !== 'auto') { z = ' z' + v; break } p = p.parentElement }
    return e.tagName.toLowerCase() + (a ? '[' + a.dataset.audit + ']' : '') + (words ? ' "' + words + '"' : '') + z;
  };
  var tops = Array.prototype.slice.call(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).filter(function(d){ return d.getClientRects().length > 0 && getComputedStyle(d).position === 'fixed' });
  tops.sort(function(a, b){ return (Number(getComputedStyle(a).zIndex) || 0) - (Number(getComputedStyle(b).zIndex) || 0) });
  var top = tops[tops.length - 1] || null;
  var over = document.documentElement.scrollWidth - W;
  if (over > 0) faults.push('the page scrolls sideways by ' + over);
  if (top) {
    var panel = top.firstElementChild || top, b = panel.getBoundingClientRect();
    if (b.left < -0.5 || b.right > W + 0.5 || b.top < -0.5 || b.bottom > H + 0.5) faults.push('the sheet runs off the screen: ' + [b.left, b.top, b.right, b.bottom].map(Math.round).join(','));
    var bad = 0, by = '';
    for (var i = 0; i < 12; i++) for (var j = 0; j < 16; j++) {
      var x = b.left + (i + 0.5) * b.width / 12, y = b.top + (j + 0.5) * b.height / 16;
      if (y < 0 || y > H) continue;
      var t = document.elementFromPoint(x, y); if (!t || !top.contains(t)) { bad++; by = name(t) }
    }
    if (bad) faults.push('the sheet is covered at ' + bad + ' of 192 points, by ' + by);
    if (getComputedStyle(document.body).overflow.indexOf('hidden') < 0) faults.push('the page behind the sheet still scrolls');
  } else if (onlySheet) return { n: 0, faults: ['no sheet is open'] };
  var root = top || document.body, y0 = scrollY, pane = top ? top.firstElementChild : null, p0 = pane ? pane.scrollTop : 0;
  var all = Array.prototype.slice.call(root.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"]'));
  all.forEach(function(e){
    if (!shown(e)) return;
    if (e.closest('.leaflet-control-attribution')) return;               // the credit line: small print, one line of links
    if (!top && e.closest('[role="dialog"][aria-modal="true"]')) return;
    e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    var rs = Array.prototype.slice.call(e.getClientRects()).sort(function(a, b){ return b.width * b.height - a.width * a.height }), r = rs[0];
    if (!r) return; n++;
    if (r.left < -0.5 || r.right > W + 0.5) { faults.push(name(e) + ' is cut by the side of the screen'); return }
    if (r.top < -0.5 || r.bottom > H + 0.5) { if (r.height < H) { faults.push(name(e) + (r.bottom > H + 0.5 && kb ? ' is under the keyboard' : ' is cut by the top or bottom of the screen')); return } }
    var c = getComputedStyle(e), own = parseFloat(c.borderTopLeftRadius) || 0;
    for (var q = e.parentElement; q && q !== root; q = q.parentElement) { var qc = getComputedStyle(q); if (qc.overflowX !== 'visible') { var qr = q.getBoundingClientRect(); if (Math.abs(qr.left - r.left) < 4 || Math.abs(qr.right - r.right) < 4) own = Math.max(own, parseFloat(qc.borderTopLeftRadius) || 0) } }   // rounded off by the box it fills
    var rad = Math.min(own, r.width / 2, r.height / 2), d = 2 + rad * 0.3;
    if (d > r.width / 2 || d > r.height / 2) d = Math.min(r.width, r.height) / 2 - 0.5;
    var pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + d, r.top + d], [r.right - d, r.top + d], [r.left + d, r.bottom - d], [r.right - d, r.bottom - d]];
    for (var k = 0; k < pts.length; k++) {
      if (pts[k][1] < 0 || pts[k][1] > H) continue;
      var t = document.elementFromPoint(pts[k][0], pts[k][1]);
      if (t && (e === t || e.contains(t))) continue;
      if (k && t && t.contains(e)) continue;                              // a corner rounded off by its own card: nothing is over it
      var lab = t && t.closest('label'); if (lab && (lab.contains(e) || (e.id && lab.htmlFor === e.id))) continue;
      faults.push(name(e) + ' at its ' + (k ? 'corner' : 'centre') + ' is under ' + name(t)); break;
    }
  });
  if (pane) pane.scrollTop = p0; else scrollTo({ top: y0, behavior: 'instant' });
  return { n: n, faults: faults };
})`

// Every field in the open sheet, one at a time, with the keys up: the field shows
// above them, and the last button can be brought above them too.
const KEYBOARD_ON = `window.__keys = ${KEYS_PX}; visualViewport.dispatchEvent(new Event('resize'))`
const KEYBOARD_OFF = `window.__keys = 0; visualViewport.dispatchEvent(new Event('resize'))`
const PRETEND_KEYS = `(function(){ window.__keys = 0; var v = window.visualViewport; if (!v) return; Object.defineProperty(v, 'height', { configurable: true, get: function(){ return window.innerHeight - window.__keys } }); Object.defineProperty(v, 'offsetTop', { configurable: true, get: function(){ return 0 } }); })()`

export async function layerSweepChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, gap, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const RANCH = `${PREFIX} layers ranch`

  // ── no number of its own ──
  const loose: string[] = []
  const walkSrc = (dir: string) => {
    for (const f of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, f.name)
      if (f.isDirectory()) walkSrc(p)
      else if (/\.(tsx?|css)$/.test(f.name)) readFileSync(p, 'utf8').split('\n').forEach((l, i) => {
        if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l) || /\{\/\*.*\*\/\}/.test(l)) return
        if (/(^|[\s"'`:])-?z-(\d|\[)|zIndex:\s*['"]?-?\d|\bz=\{-?\d|z-index:\s*-?\d/.test(l)) loose.push(`${p}:${i + 1}`)
      })
    }
  }
  walkSrc(join(process.cwd(), 'app'))
  record('75: no part of the app sets a stacking number of its own — every one is a name from lib/layers', loose.length === 0, loose.length ? loose.join(' · ').slice(0, 400) : 'every file under app/ read')

  // ── the fixture ──
  const errs: string[] = []
  const step = async (what: string, p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) errs.push(`${what}: ${error.message}`) }
  const uid = (await admin.auth.admin.createUser({ email: LAYERS_EMAIL, email_confirm: true, user_metadata: { smoke: true } })).data?.user?.id ?? ''
  if (!uid) errs.push('the owner could not be made')
  let ranch = ''
  const heavies = randomUUID(), pairs = randomUUID(), fed = randomUUID()
  const token = randomBytes(24).toString('hex')
  const place: Record<string, string> = {}
  if (uid) {
    await step('profile', admin.from('profiles').upsert({ id: uid, email: LAYERS_EMAIL, display_name: `${PREFIX} Owner`, home_county_fips: '30069' }))
    const { data: r, error } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
    if (error) errs.push(`ranch: ${error.message}`)
    ranch = (r as { id: string } | null)?.id ?? ''
    madeRanch(ranch)
  }
  const HOUR = 3_600_000, now = Date.now()
  if (ranch) {
    await step('owner', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
    const ev = (id: string, type: string, ago: number, payload: Record<string, unknown>) => ({ id, user_id: uid, ranch_id: ranch, device_id: null, type, ts: new Date(now - ago).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, ...payload } })
    const box = (lon: number, lat: number, w: number, h: number) => ({ type: 'Polygon', coordinates: [[[lon, lat], [lon + w, lat], [lon + w, lat + h], [lon, lat + h], [lon, lat]]] })
    // The small pasture sits inside the big one's own label: far out, only the big one's name may show.
    const shapes: [string, string, ReturnType<typeof box> | null][] = [
      ['North pasture', 'pasture', box(-108.24, 47.0, 0.04, 0.03)],
      ['Creek trap', 'pasture', box(-108.222, 47.0135, 0.003, 0.002)],
      ['Meadow', 'field', box(-108.19, 47.0, 0.02, 0.015)],
      ['Home yard', 'stackyard', box(-108.19, 47.02, 0.012, 0.008)],
      ['East stack', 'stack', box(-108.187, 47.022, 0.0006, 0.0004)],
      ['Windmill tank', 'tank', null],
    ]
    for (const [name, kind, geometry] of shapes) {
      const { data, error } = await admin.from('places').insert({ user_id: uid, ranch_id: ranch, name, kind, geometry, acres: geometry ? 100 : null }).select('id').single()
      if (error) errs.push(`place ${name}: ${error.message}`); else place[name] = (data as { id: string }).id
    }
    for (const [id, name, klass, head] of [[heavies, 'Heavies', 'cows', 52], [pairs, 'North pairs', 'pairs', 20]] as const) {
      await step(`bunch ${name}`, admin.from('herd_lots').insert({ id, ranch_id: ranch, class: klass, name, head_count: head, avg_weight: 1100, weight_unit: 'lb', created_by: uid, updated_by: uid }))
      await step(`head ${name}`, admin.from('events').insert(ev(randomUUID(), 'head_count_set', 96 * HOUR, { lot_id: id, reason: 'created', head_after: head, head_before: null })))
    }
    await step('a pair-out', admin.from('events').insert(ev(randomUUID(), 'group_action', 48 * HOUR, { place_id: null, action: 'split', counted: 52, stayed: 40, moved: 12, source_lot_id: heavies, source_name: 'Heavies', source_head_before: 52, source_head_after: 40, results: [{ lot_id: pairs, name: 'North pairs', head: 12, created: false, head_before: 20, head_after: 32 }] })))
    await step('hay counted', admin.from('events').insert(ev(randomUUID(), 'hay_inventory', 96 * HOUR, { bales: 400, as_of: new Date(now - 96 * HOUR).toISOString().slice(0, 10) })))
    await step('a feeding', admin.from('events').insert(ev(fed, 'hay_fed', 24 * HOUR, { bales: 4, place_id: place['North pasture'] ?? null, herd_lot_id: heavies })))
    await step('an invite', admin.from('invitations').insert({ ranch_id: ranch, invited_email: INVITED, role: 'member', token_hash: createHash('sha256').update(token).digest('hex'), created_by: uid, expires_at: new Date(now + 7 * 24 * HOUR).toISOString() }))
  }
  const seedErr = errs.join(' · ')

  const rows: string[] = []           // the table: width · page · what was opened · result
  const contexts: BrowserContext[] = []
  let failed = ''
  const colour: Record<string, unknown>[] = []

  // The walk is cut in four that share nothing but the sign-in, and run side by side.
  type Part = 'out' | 'cattle' | 'maps' | 'rest'
  let state: Awaited<ReturnType<BrowserContext['storageState']>> | undefined
  const walkAt = async (width: number, part: Part) => {
    const red: string[] = []
    const newCtx = async (signedIn: boolean) => {
      const c = await browser.newContext({ ...(signedIn ? { storageState: state } : {}), baseURL: BASE, viewport: { width, height: width === 320 ? 640 : 844 }, locale: 'en-US', timezoneId: 'America/Denver', serviceWorkers: 'block', hasTouch: true, isMobile: true, extraHTTPHeaders: HDR })
      await c.addInitScript(PRETEND_KEYS)
      contexts.push(c)
      return c
    }
    const note = (page: string, opened: string, r: { n: number; faults: string[] }) => {
      rows.push(`${width} · ${page} · ${opened} · ${r.faults.length ? `RED ${r.faults.length}` : `clear, ${r.n} controls`}`)
      for (const f of r.faults) red.push(`${page} · ${opened}: ${f}`)
    }
    const look = async (pg: Page, page: string, opened: string, sheetOnly = false) => {
      const r = await pg.evaluate(`${PROBE}(0, ${sheetOnly})`).catch(e => ({ n: 0, faults: [`could not read it: ${String(e).slice(0, 90)}`] })) as { n: number; faults: string[] }
      note(page, opened, r)
      return r
    }
    const keyboard = async (pg: Page, page: string, opened: string) => {
      const n = await pg.evaluate(`(function(){ var d = document.querySelectorAll('[role="dialog"][aria-modal="true"]'); d = d[d.length-1]; if (!d) return 0; window.__f = Array.prototype.slice.call(d.querySelectorAll('input:not([type="hidden"]):not([type="date"]):not([type="datetime-local"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea')).filter(function(e){ return e.getClientRects().length > 0 && !e.disabled }); return window.__f.length })()`).catch(() => 0) as number
      if (!n) return
      const faults: string[] = []
      for (let i = 0; i < n; i++) {
        await pg.evaluate(`window.__f[${i}].focus({ preventScroll: true })`)
        await pg.evaluate(KEYBOARD_ON)
        await pg.waitForTimeout(120)
        const f = await pg.evaluate(`(function(){ var e = window.__f[${i}], r = e.getBoundingClientRect(), H = innerHeight - ${KEYS_PX}; if (r.top < -0.5 || r.bottom > H + 0.5) return 'the field being typed in (' + (e.getAttribute('data-audit') || e.name || e.placeholder || e.type) + ') is not in view with the keyboard up: ' + Math.round(r.top) + '–' + Math.round(r.bottom) + ' of ' + H; var t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t === e ? '' : 'the field being typed in is covered with the keyboard up' })()`) as string
        if (f) faults.push(f)
        if (i < n - 1) { await pg.evaluate(KEYBOARD_OFF); await pg.waitForTimeout(30) }
      }
      const r = await pg.evaluate(`${PROBE}(${KEYS_PX}, true)`).catch(() => ({ n: 0, faults: ['could not read it with the keyboard up'] })) as { n: number; faults: string[] }
      await pg.evaluate(KEYBOARD_OFF)
      note(page, `${opened}, keyboard up`, { n: r.n, faults: [...faults, ...r.faults] })
    }
    const closeAll = async (pg: Page) => {
      for (let i = 0; i < 4 && await pg.locator('[role="dialog"][aria-modal="true"]').count(); i++) { await pg.keyboard.press('Escape').catch(() => {}); await pg.waitForTimeout(150) }
    }
    /** Tap what opens it, wait for a sheet, read it, type in it, tap the dimmer, and see it gone. */
    const sheet = async (pg: Page, page: string, opened: string, open: () => Promise<unknown>, dimmer = false) => {
      await open().catch(() => {})
      const up = await pg.locator('[role="dialog"][aria-modal="true"]').first().waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
      if (!up) { note(page, opened, { n: 0, faults: ['did not open'] }); return false }
      await pg.waitForTimeout(250)
      await look(pg, page, opened, true)
      await keyboard(pg, page, opened)
      if (dimmer) {
        await pg.mouse.click(width / 2, 6)
        const gone = await pg.locator('[role="dialog"][aria-modal="true"]').first().waitFor({ state: 'detached', timeout: 3_000 }).then(() => true).catch(() => false)
        note(page, `${opened}, a tap on the dimmer`, { n: 1, faults: gone ? [] : ['the sheet did not close'] })
      }
      return true
    }
    const recordSheet = async (pg: Page, page: string, all: boolean) => {
      const openIt = () => pg.locator('[data-audit="record-fab"], [data-audit="record-button"]').locator('visible=true').first().click({ timeout: 6_000 })
      if (!(await sheet(pg, page, 'Record', openIt, true))) return
      if (!all) return
      await openIt().catch(() => {})
      await pg.locator('[data-audit="record-sheet"] [data-audit^="tile-"]').first().waitFor({ timeout: 6_000 }).catch(() => {})
      const tiles = await pg.locator('[data-audit="record-sheet"] [data-audit^="tile-"]').evaluateAll(es => es.map(e => (e as HTMLElement).dataset.audit!))
      if (tiles.length < 8) note(page, 'Record', { n: 0, faults: [`only ${tiles.length} kinds offered`] })
      for (const t of tiles) {
        if (!(await pg.locator(`[data-audit="${t}"]`).count())) { await closeAll(pg); await openIt().catch(() => {}); await pg.locator(`[data-audit="${t}"]`).waitFor({ timeout: 5_000 }).catch(() => {}) }
        const at = pg.url()
        await sheet(pg, page, `Record › ${t.slice(5)}`, () => pg.locator(`[data-audit="${t}"]`).click({ timeout: 4_000 }))
        if (pg.url() !== at) { await pg.goto(at, { waitUntil: 'domcontentloaded' }).catch(() => {}); await pg.waitForTimeout(1_500) }
        const back = pg.locator('[data-audit="record-sheet"] button').filter({ hasText: /^Back$/ }).first()
        if (await back.count()) await back.click({ timeout: 2_000 }).catch(() => {})
      }
      await closeAll(pg)
    }
    const go = async (pg: Page, path: string, settle = 1_200) => {
      const res = await pg.goto(path, { waitUntil: 'domcontentloaded' }).catch(() => null)
      await pg.locator('main, [data-audit="ranch-map"], h1').first().waitFor({ timeout: 20_000 }).catch(() => {})
      await pg.waitForLoadState('networkidle', { timeout: 4_000 }).catch(() => {})
      await pg.waitForTimeout(settle)
      return res?.status() ?? 0
    }
    /** A page: as it stands, then with everything on it that folds folded open. */
    const page = async (pg: Page, path: string, label: string, want = 200) => {
      const status = await go(pg, path)
      if (status !== want) { note(label, 'the page', { n: 0, faults: [`answered ${status}, wanted ${want}`] }); return }
      await look(pg, label, 'the page')
      const folds = await pg.evaluate(`(function(){ var n = 0; document.querySelectorAll('main [aria-expanded="false"]').forEach(function(b){ if (b.tagName === 'BUTTON' && b.getClientRects().length && !b.closest('[data-audit="map-key"]') && !b.getAttribute('aria-haspopup')) { b.click(); n++ } }); document.querySelectorAll('main details:not([open]) > summary').forEach(function(s){ if (s.getClientRects().length) { s.click(); n++ } }); return n })()`).catch(() => 0) as number
      if (folds) { await pg.waitForTimeout(700); await look(pg, label, `${folds} folds opened`) }
    }
    const hold = (pg: Page, sel: string) => () => pg.locator(sel).locator('visible=true').first().click({ button: 'right', position: { x: 12, y: 12 }, timeout: 6_000 })

    // ═══ signed out ═══
    if (part === 'out') {
    const out = await (await newCtx(false)).newPage()
    await page(out, '/', 'Morning page')
    await page(out, '/weather?county=30069', 'Weather, signed out')
    await out.evaluate(`(function(){ var m = document.querySelector('.leaflet-container'); if (m) scrollTo(0, scrollY + m.getBoundingClientRect().bottom - innerHeight + 10) })()`)
    await sheet(out, 'Weather, signed out', 'Record → the sign-in sheet', () => out.locator('[data-audit="record-fab"]').click({ timeout: 6_000 }), true)
    for (const [path, label] of [['/markets', 'Markets, signed out'], ['/today', 'Today, signed out'], ['/ranch', 'Ranch, signed out'], ['/runout', 'Run-out'], ['/pilot', 'Pilot'], ['/signin', 'Sign in'], [`/invite/${token}`, 'Invite'], ['/on-this-phone', 'On this phone'], ['/auth/reset', 'Reset'], ['/privacy', 'Privacy'], ['/terms', 'Terms']]) await page(out, path, label)

    // The ask to put it on the home screen: an iPhone on its second day
    const phone = await browser.newContext({ baseURL: BASE, viewport: { width, height: width === 320 ? 640 : 844 }, serviceWorkers: 'block', hasTouch: true, isMobile: true, extraHTTPHeaders: HDR, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' })
    contexts.push(phone)
    await phone.addInitScript(`try { localStorage.setItem('dryline_install', JSON.stringify({ days: ['2020-01-01'], saves: 0, checks: 0, dismissedAt: null, installedAt: null })) } catch (e) {}`)
    const ask = await phone.newPage()
    await sheet(ask, 'Morning page', 'the home-screen ask', () => ask.goto('/', { waitUntil: 'load' }))
    await phone.close()
    return red
    }

    // ═══ signed in ═══
    const inn = await newCtx(true)
    const pg = await inn.newPage()
    if (part === 'cattle') {
    // Cattle, and everything a bunch offers
    await page(pg, '/ranch/cattle', 'Cattle')
    for (const id of [heavies, pairs]) {
      const who = id === heavies ? 'Heavies' : 'North pairs'
      if (!(await sheet(pg, 'Cattle', `hold ${who}`, hold(pg, `#lot-${id}`), id === heavies))) continue
      if (id === heavies) { await hold(pg, `#lot-${id}`)().catch(() => {}); await pg.locator('[data-audit="row-actions-sheet"]').waitFor({ timeout: 5_000 }).catch(() => {}) }
      const acts = (await pg.locator('[data-audit="row-action-fix"], [data-audit="row-action-extra"]').allInnerTexts()).map(t => t.trim())
      if (acts.length < 3) note('Cattle', `hold ${who}`, { n: 0, faults: [`offers only ${acts.join(', ') || 'nothing'}`] })
      for (const a of acts) {
        await go(pg, '/ranch/cattle', 500)
        await hold(pg, `#lot-${id}`)().catch(() => {})
        await pg.locator('[data-audit="row-actions-sheet"]').waitFor({ timeout: 5_000 }).catch(() => {})
        await pg.locator('[data-audit="row-actions-sheet"] button').filter({ hasText: a }).first().click({ timeout: 5_000 }).catch(() => {})
        await pg.waitForTimeout(1_300)
        const inSheet = await pg.locator('[role="dialog"][aria-modal="true"]').count() > 0
        await look(pg, 'Cattle', `${who} › ${a}`)
        if (inSheet) await keyboard(pg, 'Cattle', `${who} › ${a}`)
        await closeAll(pg)
      }
    }
    await go(pg, '/ranch/cattle', 500)
    await pg.locator('[data-audit="new-bunch-button"]').first().click({ timeout: 5_000 }).catch(() => {})
    await pg.waitForTimeout(500)
    await look(pg, 'Cattle', 'New bunch')

    // Today, with a feeding row and a calving row
    await page(pg, '/today', 'Today')
    const order = await pg.evaluate(`(function(){ var v = function(s){ var e = Array.prototype.slice.call(document.querySelectorAll(s)).filter(function(x){ return x.getClientRects().length > 0 })[0]; return e ? e.getBoundingClientRect() : null }; var f = v('[data-audit="feeding-card"]'), c = v('[data-audit="calving-card"]'); return { fed: !!f, calving: !!c, below: !!f && !!c && c.top >= f.bottom - 0.5 } })()`) as { fed: boolean; calving: boolean; below: boolean }
    note('Today', 'the calving row sits below the feeding row', { n: 2, faults: order.below ? [] : [`feeding row ${order.fed ? 'there' : 'MISSING'} · calving row ${order.calving ? 'there' : 'MISSING'} · below ${order.below}`] })
    await recordSheet(pg, 'Today', true)

    // Hay and the usual
    await page(pg, '/ranch/hay', 'Hay')
    await sheet(pg, 'Hay', 'Usual feeding', () => pg.locator('[data-audit="usual-new"], [data-audit="usual-change"], [data-audit="usual-section"] button').locator('visible=true').first().click({ timeout: 6_000 }), true)

    // Markets, and an opened bunch
    await page(pg, '/markets', 'Markets')
    if (await pg.locator('[data-audit="barn-line"] button, button[aria-haspopup="dialog"]').locator('visible=true').count()) await sheet(pg, 'Markets', 'Where I sell', () => pg.locator('[data-audit="barn-line"] button, button[aria-haspopup="dialog"]').locator('visible=true').first().click({ timeout: 6_000 }), true)
    await page(pg, `/markets?lot=${heavies}`, 'Markets, a bunch opened')
    return red
    }

    if (part === 'maps') {
    // Weather and its maps, with the map low on the screen: where the sheet was covered
    await page(pg, '/weather', 'Weather')
    const maps = await pg.locator('.leaflet-container').count()
    if (!maps) note('Weather', 'the drought map', { n: 0, faults: ['no map on the page'] })
    await pg.evaluate(`(function(){ var m = document.querySelector('.leaflet-container'); if (m) scrollTo(0, scrollY + m.getBoundingClientRect().bottom - innerHeight + 10) })()`)
    await recordSheet(pg, 'Weather, map behind', true)
    const pics = pg.locator('main .cursor-pointer:has(> img), main .cursor-pointer:has(img)').locator('visible=true')
    if (await pics.count()) await sheet(pg, 'Weather', 'a map picture, full screen', () => pics.first().click({ timeout: 6_000 }), true)
    else rows.push(`${width} · Weather · a map picture, full screen · no page mounts one today, so there was none to open`)
    for (const [path, label] of [['/weather/locations', 'Weather locations'], ['/weather/programs', 'Programs'], ['/weather/radar', 'Radar']]) await page(pg, path, label)

    // Places and the ranch map
    await page(pg, '/ranch', 'Ranch')
    await page(pg, '/ranch?tab=record', 'Ranch, the record')
    await page(pg, '/ranch?tab=ground', 'Ground')
    if (await pg.locator('[data-audit="row-actions"]').locator('visible=true').count()) await sheet(pg, 'Ground', 'hold a place', hold(pg, '[data-audit="row-actions"]'), true)
    await go(pg, '/ranch?tab=ground', 2_500)
    await pg.locator('[data-audit="ranch-map"]').scrollIntoViewIfNeeded().catch(() => {})
    const mapSays = await pg.evaluate(`(function(){
      var words = function(s){ return Array.prototype.slice.call(document.querySelectorAll('[data-audit="ranch-map"] ' + s)).map(function(e){ return e.innerText.replace(/\\s+/g, ' ').trim() }) };
      var boxes = Array.prototype.slice.call(document.querySelectorAll('[data-audit="ranch-map"] .dryline-place-label')).map(function(e){ return e.getBoundingClientRect() }), hits = 0;
      boxes.forEach(function(a, i){ boxes.slice(i + 1).forEach(function(b){ if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) hits++ }) });
      return { names: words('[data-audit="map-place-name"]'), overlaps: hits, stacks: document.querySelectorAll('[data-audit="ranch-map"] [data-audit="map-stack"]').length }
    })()`) as { names: string[]; overlaps: number; stacks: number }
    await pg.locator('[data-audit="map-key-open"]').click({ timeout: 5_000 }).catch(() => {})
    await pg.waitForTimeout(250)
    await look(pg, 'Ground', 'the map’s Key')
    const key = await pg.evaluate(`(function(){
      var box = document.querySelector('[data-audit="ranch-map"] [data-audit="map-box"]'), list = document.querySelector('[data-audit="map-key-list"]'), pill = document.querySelector('[data-audit="ranch-map"] [data-audit="map-pill"]');
      if (!box || !list || !pill) return null;
      var b = box.getBoundingClientRect(), l = list.getBoundingClientRect(), clash = 0;
      document.querySelectorAll('[data-audit="ranch-map"] [data-audit="map-pill"], [data-audit="ranch-map"] .leaflet-control-zoom, [data-audit="ranch-map"] .leaflet-control-attribution').forEach(function(e){ var r = e.getBoundingClientRect(); if (l.left < r.right && l.right > r.left && l.top < r.bottom && l.bottom > r.top) clash++ });
      return { inside: l.left >= b.left && l.right <= b.right + 0.5 && l.top >= b.top && l.bottom <= b.bottom + 0.5, clash: clash, rows: Array.prototype.slice.call(list.querySelectorAll('[data-audit="map-key-row"]')).map(function(e){ var c = getComputedStyle(e.querySelector('span')).backgroundColor.match(/\\d+/g).slice(0, 3).map(function(n){ return Number(n).toString(16).padStart(2, '0') }).join('').toUpperCase(); return e.innerText.replace(/\\s+/g, ' ').trim() + ' #' + c }) }
    })()`) as { inside: boolean; clash: number; rows: string[] } | null
    await pg.locator('[data-audit="map-key-open"]').click({ timeout: 5_000 }).catch(() => {})
    await sheet(pg, 'Ground', 'a place on the map', () => pg.locator(`[data-audit="ranch-map-place-button"][data-place="${place['North pasture']}"]`).evaluate(e => (e as HTMLElement).click()), true)
    await pg.locator('[data-audit="ranch-map"]').scrollIntoViewIfNeeded().catch(() => {})
    await recordSheet(pg, 'Ground, map behind', true)
    await go(pg, '/ranch?tab=ground', 1_500)
    // One kind is open at a time, so each is opened and read by itself.
    const swatches = { rows: 0, both: 0 }
    const groups = pg.locator('[data-audit="ranch-tab-ground"] button[aria-expanded]:not([data-audit="map-key-open"])')
    for (let g = 0; g < await groups.count(); g++) {
      if (await groups.nth(g).getAttribute('aria-expanded') !== 'true') { await groups.nth(g).click({ timeout: 4_000 }).catch(() => {}); await pg.waitForTimeout(200) }
      const seen = await pg.evaluate(`(function(){ var w = Array.prototype.slice.call(document.querySelectorAll('[data-audit="place-kind"]')).filter(function(e){ return e.getClientRects().length > 0 }); return { rows: w.length, both: w.filter(function(e){ var r = e.parentElement.parentElement.querySelector('[data-audit="kind-swatch"]'); return r && r.getClientRects().length > 0 && /[a-z]/i.test(e.innerText) }).length } })()`) as { rows: number; both: number }
      swatches.rows += seen.rows; swatches.both += seen.both
    }
    colour.push({ width, mapSays, key, swatches })
    await page(pg, `/ranch/places/${place['North pasture']}`, 'A place')
    await pg.locator('.leaflet-container').first().scrollIntoViewIfNeeded().catch(() => {})
    await recordSheet(pg, 'A place, map behind', true)
    await go(pg, `/ranch/places/${place['Windmill tank']}`)
    const draw = pg.locator('[data-audit="place-draw-open"]').first()
    if (await draw.count()) {
      await draw.click({ timeout: 5_000 }).catch(() => {})
      await pg.waitForTimeout(1_500)
      await look(pg, 'A place', 'Draw it, the map full screen')
      const held = await pg.evaluate(`getComputedStyle(document.body).overflow`)
      if (!String(held).includes('hidden')) red.push('A place · Draw it: the page behind the full-screen map still scrolls')
    } else note('A place', 'Draw it, the map full screen', { n: 0, faults: ['no Draw button on an undrawn place'] })

    return red
    }

    // The rest of the ranch, and the account
    await page(pg, '/ranch/activity', 'Activity')
    if (await pg.locator('[data-audit="row-actions"]').locator('visible=true').count()) await sheet(pg, 'Activity', 'hold a record', hold(pg, '[data-audit="row-actions"]'), true)
    await page(pg, `/ranch/activity/${fed}`, 'A record')
    const edit = pg.locator('main button').filter({ hasText: /^(Fix|Edit)/ }).locator('visible=true').first()
    if (await edit.count()) { await edit.click({ timeout: 4_000 }).catch(() => {}); await pg.waitForTimeout(600); await look(pg, 'A record', 'its Fix form') }
    await page(pg, '/ranch/tally', 'Tally')
    await page(pg, '/ranch/work', 'Work')
    await page(pg, '/account', 'Account')
    note('Account', 'the copy row', { n: 1, faults: await pg.locator('[data-audit="copy-row"]').locator('visible=true').count() ? [] : ['not on the page'] })
    await sheet(pg, 'Account', 'Tell PK', () => pg.locator('[data-audit="tell-pk"]').first().click({ timeout: 6_000 }), true)
    await page(pg, '/account/trash', 'Trash')
    await page(pg, '/on-this-phone', 'On this phone, signed in')

    // A receipt up, short and tall: Record still takes the tap beside it
    await go(pg, '/today')
    const recordNow = () => pg.locator('[data-audit="record-fab"]').click({ timeout: 6_000 })
    await recordNow().catch(() => {})
    await pg.locator('[data-audit="tile-note"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.locator('[data-audit="record-sheet"] textarea').first().fill('Sweep note').catch(() => {})
    await pg.locator('[data-audit="record-save"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.waitForTimeout(1_500)
    const receipt = await pg.locator('[data-audit="save-strip"]').locator('visible=true').count()
    note('Today, a receipt up', 'the receipt', { n: receipt, faults: receipt ? [] : ['no receipt on screen'] })
    await look(pg, 'Today, a receipt up', 'the page')
    await sheet(pg, 'Today, a receipt up', 'Record', recordNow)
    await pg.locator('[data-audit="tile-cattle_counted"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.locator(`[data-audit="count-bunch-option"][data-lot="${heavies}"]`).click({ timeout: 6_000 }).catch(() => {})
    await pg.getByLabel('Counted', { exact: true }).first().fill('38').catch(() => {})
    await pg.locator('[data-audit="record-save"]').click({ timeout: 6_000 }).catch(() => {})
    const tall = await pg.locator('[data-audit="follow-up"]').locator('visible=true').first().waitFor({ timeout: 30_000 }).then(() => true).catch(() => false)
    note('Today, a receipt up', 'a short count’s receipt with its three choices', { n: 3, faults: tall ? [] : ['the choices never came up'] })
    await look(pg, 'Today, a receipt up', 'the page under the three choices')
    await sheet(pg, 'Today, a receipt up', 'Record, over the three choices', recordNow, true)

    // The waiting sheet: a record made with no signal, and the line that stands for it
    await go(pg, '/today')
    await inn.setOffline(true)
    await pg.locator('[data-audit="record-fab"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.locator('[data-audit="tile-note"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.locator('[data-audit="record-sheet"] textarea').first().fill('Sweep note').catch(() => {})
    await pg.locator('[data-audit="record-save"]').click({ timeout: 6_000 }).catch(() => {})
    await pg.waitForTimeout(1_500)
    await look(pg, 'Today, no signal', 'the save strip up')
    const wait = pg.locator('[data-audit="waiting-layer"] button').first()
    if (await wait.waitFor({ state: 'visible', timeout: 45_000 }).then(() => true).catch(() => false)) {
      await look(pg, 'Today, no signal', 'the waiting line up')
      await sheet(pg, 'Today, no signal', 'the waiting sheet', () => wait.click({ timeout: 5_000 }), true)
    } else note('Today, no signal', 'the waiting line', { n: 0, faults: ['never came up in 45 s'] })
    await inn.setOffline(false)
    return red
  }

  const reds: string[][] = [[], []]
  try {
    const c = await browser.newContext({ baseURL: BASE, serviceWorkers: 'block', extraHTTPHeaders: HDR })
    contexts.push(c)
    const pg = await c.newPage()
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: LAYERS_EMAIL })
    await pg.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/ranch/cattle`, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await pg.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
    await pg.locator('[data-audit="lot-row"]').first().waitFor({ timeout: 30_000 }).catch(() => {})
    const mine = /Heavies/.test(await pg.locator('body').innerText().catch(() => ''))
    state = await c.storageState()
    const parts: [number, Part][] = [320, 390].flatMap(w => (mine && !seedErr ? ['out', 'cattle', 'maps', 'rest'] : ['out']).map(p => [w, p] as [number, Part]))
    if (!mine || seedErr) for (const r of reds) r.push(`could not confirm this is the sweep's own ranch (${seedErr || 'no Heavies on Cattle'}) — nothing signed in was read`)
    const done = await Promise.allSettled(parts.map(([w, p]) => walkAt(w, p)))
    done.forEach((r, i) => reds[parts[i][0] === 320 ? 0 : 1].push(...(r.status === 'fulfilled' ? r.value : [`the ${parts[i][1]} walk stopped: ${String(r.reason).slice(0, 200)}`])))
  } catch (e) { failed = String(e).slice(0, 200) } finally {
    for (const c of contexts) await c.close().catch(() => {})
    if (ranch) { await admin.from('invitations').delete().eq('ranch_id', ranch) }
  }

  // The same fault on many steps is said once, with how many and the first of them.
  const say = (list: string[]) => {
    const by = new Map<string, string[]>()
    for (const l of list) { const at = l.indexOf(': '), f = l.slice(at + 2); by.set(f, [...(by.get(f) ?? []), l.slice(0, at)]) }
    return [...by].slice(0, 80).map(([f, at]) => `\n        ${f} — ${at[0]}${at.length > 1 ? ` and ${at.length - 1} more` : ''}`).join('')
  }
  console.log('\n  page · what was opened · result')
  for (const w of [320, 390]) for (const r of rows.filter(x => x.startsWith(`${w} `)).sort()) console.log(`  ${r}`)
  for (const [i, w] of [320, 390].entries()) {
    const n = rows.filter(r => r.startsWith(`${w} `)).length
    record(`75: at ${w}, nothing covers anything — every page and every sheet, menu and pop-up on it: each button and field is the top thing at its centre and corners, an open sheet is in front across its whole box with the page behind held still, and nothing runs off the screen or under the keyboard`,
      !failed && n > 60 && reds[i].length === 0, `${n} steps · ${reds[i].length} faults${failed ? ` · ${failed}` : ''}${say(reds[i])}`)
  }
  const KEY = ['Pasture 2 #399D5B', 'Field 1 #B08B0E', 'Stackyard 1 #65300C', 'Stack 1 #230F07', 'Tank 1 #176AC9']
  const okAt = (c: Record<string, unknown>) => {
    const m = c.mapSays as { names: string[]; overlaps: number; stacks: number }, k = c.key as { inside: boolean; clash: number; rows: string[] } | null, s = c.swatches as { rows: number; both: number }
    return m.names.includes('North pasture') && !m.names.includes('Creek trap') && m.overlaps === 0 && m.stacks === 1 && !!k && k.inside && k.clash === 0 && [...k.rows].sort().join('|') === [...KEY].sort().join('|') && s.rows >= 6 && s.both === s.rows
  }
  record('75: the ranch map in colour, 320 and 390 — Key lists only the kinds this ranch has with the swatch, the word and how many, inside the map and off its own controls; the big pasture is named and the small one on top of its name waits; no two names touch; a stack is a solid marker; every place in the list has its swatch and its word',
    colour.length === 2 && colour.every(okAt), JSON.stringify(colour).slice(0, 1100))
  gap('75: a date wheel or a select list opened inside a sheet is in front of it and wholly on screen', 'the phone draws both itself, outside the page, so no browser check can read them; every one in the app is the phone’s own')
}
