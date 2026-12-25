// ─── Fast tier, section 27 — the first minute (Block 67) ─────────────────────
// /runout: two numbers, no account. Every string is read as PAINTED (innerText
// of a visible element) and pinned to the order's own words; the day the page
// worked from is read off the page (data-day) before its answer is believed.
//
//   a. at 320 and 390, the phone's clock pushed to 11:30 PM on Dec 20, 2026: the
//      answer is the exact day worked from the phone's day, with no button, no
//      scrolling to it, and it is the biggest words on the page;
//   b. typing sends no request carrying the numbers, and they are not in the address;
//   c. "Text this to a neighbor" hands over the blank link, or copies it;
//   d. a new account from "Save this to my ranch" lands on the hay page with a
//      count of 679, a usual of 7 and the same run-out date (SMOKE-FAST ranch, swept);
//   e. signing in to the Test Ranch with numbers kept writes nothing and says so;
//   f. the front-door lines, and signed in the page writes nothing.

import type { Browser, BrowserContext, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { firstMinute, phoneDay } from '../../lib/hay/first-minute'
import { madeRanchInApp } from './ranch-sweep'

export const FIRST_EMAIL = 'smoke-fast-first@dryline.farm'
const TEST_OWNER = 'kiehl.preston+testranch@gmail.com'
const KEY = 'dryline_runout_v1'
const REFUSED = 'Your ranch already has a hay record. Nothing was changed.'
const SHARE_URL = 'https://dryline.farm/runout'
const SHARE_WORDS = 'How long will your hay last? Two numbers.'
const WRITE_ROUTES = /^\/api\/(log|ranch\/usual|ranch\/turnout|setup)$/

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
  FOUR: string[]
  /** The signed-in SMOKE-FAST owner's context (a ranch with no hay on record). */
  ownerCtx: BrowserContext
}

export async function firstMinuteChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX, FOUR } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const phone = (width: number, height: number) => browser.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'America/Denver', serviceWorkers: 'block', extraHTTPHeaders: HDR })
  const txt = async (pg: Page, sel: string) => (await pg.locator(sel).first().isVisible().catch(() => false)) ? ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim() : ''
  const open = async (pg: Page) => {
    const res = await pg.goto('/runout', { waitUntil: 'domcontentloaded' }).catch(() => null)
    await pg.locator('[data-audit="runout-form"]').waitFor({ timeout: 25_000 }).catch(() => {})
    // The page knows the phone's day once it is awake: wait for that, not for the first paint.
    await pg.waitForFunction(`(function(){ var e = document.querySelector('[data-audit="runout-answer"]'); return !!e && !!e.getAttribute('data-day') })()`, undefined, { timeout: 15_000 }).catch(() => {})
    return { status: res?.status() ?? 0, title: await txt(pg, 'main[data-audit="runout"] h1') }
  }
  // Real keys, one at a time (Block 59): fill sets the value whole and cannot see a box lose its place.
  const type = async (pg: Page, sel: string, v: string) => { const l = pg.locator(sel); await l.click(); await l.press('ControlOrMeta+a'); await l.press('Backspace'); if (v) await l.pressSequentially(v, { delay: 30 }) }
  const carried = (u: string, body: string | null) => /679|2027-05-15/.test(decodeURIComponent(u)) || /679|2027-05-15/.test(body ?? '')

  // ── a + b — the page, signed out, at both widths, the phone's clock at 11:30 PM on Dec 20, 2026 ──
  for (const [width, height] of [[320, 568], [390, 844]] as const) {
    const c = await phone(width, height)
    const pg = await c.newPage()
    await pg.clock.install({ time: new Date('2026-12-21T06:30:00Z') })   // 11:30 PM Dec 20 in Denver, the phone's own zone here
    const sent: { url: string; method: string; carried: boolean }[] = []
    let typing = false
    pg.on('request', r => { if (typing) sent.push({ url: r.url(), method: r.method(), carried: carried(r.url(), r.postData()) }) })
    const o = await open(pg)
    const day = await pg.locator('[data-audit="runout-answer"]').getAttribute('data-day').catch(() => null)
    const before = await pg.locator('[data-audit="runout-line"]').count()
    const buttonsBefore = await pg.locator('[data-audit="runout-actions"] button').count()
    typing = true
    await type(pg, '[data-audit="runout-on-hand"]', '679')
    const half = await pg.locator('[data-audit="runout-line"]').count()
    await type(pg, '[data-audit="runout-per-day"]', '7')
    const line = await txt(pg, '[data-audit="runout-line"]'), quiet = await txt(pg, '[data-audit="runout-quiet"]')
    const noTurnout = await pg.locator('[data-audit="runout-turnout-line"]').count()
    const want = day ? firstMinute({ onHand: 679, perDay: 7, turnout: null }, day) : null
    // The answer is on the first screen and is the biggest words on the page.
    const box = await pg.evaluate(`(function(){
      var l = document.querySelector('[data-audit="runout-line"]'), h = document.querySelector('main[data-audit="runout"] h1');
      if (!l || !h) return null;
      var r = l.getBoundingClientRect(), size = function (e) { return parseFloat(getComputedStyle(e).fontSize) };
      var biggest = 0; document.querySelectorAll('body *').forEach(function (e) { if (e !== l && e.children.length === 0 && (e.textContent || '').trim() && e.getClientRects().length) biggest = Math.max(biggest, size(e)) });
      return { bottom: Math.round(r.bottom + window.scrollY), scrolled: window.scrollY, high: window.innerHeight, line: size(l), next: biggest, wide: document.documentElement.scrollWidth, inner: window.innerWidth };
    })()`).catch(() => null) as { bottom: number; scrolled: number; high: number; line: number; next: number; wide: number; inner: number } | null
    // A zero takes the answer away whole; the number back brings it back.
    await type(pg, '[data-audit="runout-per-day"]', '0')
    const atZero = await pg.locator('[data-audit="runout-line"]').count(), zeroText = await txt(pg, '[data-audit="runout-answer"]')
    await type(pg, '[data-audit="runout-per-day"]', '')
    const atBlank = await pg.locator('[data-audit="runout-line"]').count()
    await type(pg, '[data-audit="runout-per-day"]', '7')
    await pg.locator('[data-audit="runout-turnout"]').fill('2027-05-15')
    const turnout = await txt(pg, '[data-audit="runout-turnout-line"]')
    const wantT = day ? firstMinute({ onHand: 679, perDay: 7, turnout: '2027-05-15' }, day) : null
    await pg.waitForTimeout(1_500)
    typing = false
    const kept = await pg.evaluate(`localStorage.getItem(${JSON.stringify(KEY)})`).catch(() => null) as string | null
    const address = pg.url()
    const buttons = (await pg.locator('[data-audit="runout-actions"] button').allInnerTexts().catch(() => [])).map(s => s.trim())

    const mine = o.status === 200 && o.title === 'How long will your hay last?'
    record(`67 at ${width}: signed out, "How long will your hay last?" answers as the numbers are typed — the exact day worked from the phone's own day (11:30 PM on Dec 20, 2026), no button to press`,
      mine && day === '2026-12-20' && before === 0 && buttonsBefore === 0 && half === 0 && !!want && line === want.line && line === 'Runs out around Sat, Mar 27, 2027.' && quiet === 'At 7 bales a day, every day. Change a number and it changes.' && noTurnout === 0,
      !mine ? `not the page: ${o.status} "${o.title}" — nothing read` : `phone's day ${day} · before typing ${before} answer line(s), ${buttonsBefore} button(s) · with one number ${half} · painted "${line}" · worked "${want?.line}" · "${quiet}"`)
    record(`67 at ${width}: the answer is on the first screen with no scrolling, is the biggest words on the page, and nothing scrolls sideways`,
      mine && !!box && box.scrolled === 0 && box.bottom <= box.high && box.line > box.next && box.wide <= box.inner,
      !mine ? 'not the page — nothing read' : box ? `answer ends at ${box.bottom} of ${box.high} px (scrolled ${box.scrolled}) · answer ${box.line}px, next biggest ${box.next}px · page ${box.wide} wide in ${box.inner}` : 'the answer line was not found')
    record(`67 at ${width}: a zero or a blank in "Bales fed a day" leaves no answer line at all, and a turnout day adds the order's one line`,
      mine && atZero === 0 && zeroText === '' && atBlank === 0 && !!wantT && turnout === wantT.turnoutLine && turnout === 'About 343 bales short of turnout on May 15.',
      !mine ? 'not the page — nothing read' : `at 0: ${atZero} line(s), answer reads "${zeroText}" · blank: ${atBlank} · turnout painted "${turnout}" · worked "${wantT?.turnoutLine}" (${wantT?.turnout?.days} days × 7 = ${wantT?.turnout?.needed} needed − 679)`)
    const carrying = sent.filter(s => s.carried)
    record(`67 at ${width}: nothing leaves the phone — while 679, 7 and May 15 were typed no request carried them, they are not in the address, and the phone holds them`,
      mine && carrying.length === 0 && !/679|2027/.test(address) && !!kept && /"679"/.test(kept) && /2027-05-15/.test(kept) && buttons.join(' | ') === 'Save this to my ranch | Text this to a neighbor',
      !mine ? 'not the page — nothing read' : `${sent.length} request(s) of any kind while typing${sent.length ? ` (${[...new Set(sent.map(s => { try { return new URL(s.url).pathname } catch { return '?' } }))].slice(0, 4).join(', ')})` : ''} · ${carrying.length} carrying a number · address ${new URL(address).pathname}${new URL(address).search} · kept on the phone: ${kept ? 'yes' : 'NO'} · buttons "${buttons.join(' | ')}"`)

    if (width === 390) {
      // Half way into sign-up and back: the address carries no number, and the page still holds his.
      await pg.locator('[data-audit="runout-save"]').click().catch(() => {})
      await pg.waitForURL(u => u.pathname === '/signin', { timeout: 20_000 }).catch(() => {})
      const at = new URL(pg.url())
      const heading = ((await pg.locator('main p.font-fraunces').first().innerText().catch(() => '')) ?? '').trim()
      await open(pg)
      const back = [await pg.locator('[data-audit="runout-on-hand"]').inputValue().catch(() => ''), await pg.locator('[data-audit="runout-per-day"]').inputValue().catch(() => ''), await pg.locator('[data-audit="runout-turnout"]').inputValue().catch(() => '')]
      const again = await txt(pg, '[data-audit="runout-line"]')
      record('67: "Save this to my ranch" goes to sign-up with no number in the address; leaving half way and coming back signed out, the page still holds his numbers',
        at.pathname === '/signin' && at.searchParams.get('mode') === 'signup' && at.searchParams.get('next') === '/runout?keep=1' && !/679|2027/.test(at.href) && heading === 'Create your account' && back.join(',') === '679,7,2027-05-15' && again === 'Runs out around Sat, Mar 27, 2027.',
        `${at.pathname}${at.search} · "${heading}" · back on /runout: ${back.join(' / ')} · "${again}"`)
    }
    await c.close()
  }

  // ── c — the share is the blank page's link ──
  {
    const c = await phone(390, 844)
    await c.addInitScript(`(function(){ window.__shared = []; Object.defineProperty(navigator, 'share', { configurable: true, value: function (data) { window.__shared.push(data); return Promise.resolve() } }) })()`)
    const pg = await c.newPage()
    const o = await open(pg)
    await type(pg, '[data-audit="runout-on-hand"]', '679'); await type(pg, '[data-audit="runout-per-day"]', '7')
    const word = await txt(pg, '[data-audit="runout-text"]')
    await pg.locator('[data-audit="runout-text"]').click().catch(() => {})
    await pg.waitForTimeout(400)
    const shared = await pg.evaluate('window.__shared').catch(() => []) as { text?: string; url?: string; title?: string }[]
    record('67: "Text this to a neighbor" hands the phone\'s share sheet the blank page\'s link and the order\'s words — never the numbers',
      o.status === 200 && word === 'Text this to a neighbor' && shared.length === 1 && shared[0].url === SHARE_URL && shared[0].text === SHARE_WORDS && !/679|\b7\b/.test(JSON.stringify(shared[0])),
      `button "${word}" · handed over ${shared.length ? JSON.stringify(shared[0]) : 'NOTHING'}`)
    await c.close()

    const c2 = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'], extraHTTPHeaders: HDR })
    await c2.addInitScript(`(function(){ try { Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }) } catch (e) {} })()`)
    const p2 = await c2.newPage()
    const o2 = await open(p2)
    await type(p2, '[data-audit="runout-on-hand"]', '679'); await type(p2, '[data-audit="runout-per-day"]', '7')
    await p2.locator('[data-audit="runout-text"]').click().catch(() => {})
    await p2.waitForTimeout(400)
    const said = await txt(p2, '[data-audit="runout-text"]')
    const clip = await p2.evaluate('navigator.clipboard.readText()').catch(e => `could not read the clipboard: ${e instanceof Error ? e.message.slice(0, 60) : e}`) as string
    record('67: with no share sheet the link is copied and the button says "Link copied"', o2.status === 200 && said === 'Link copied' && clip === SHARE_URL, `button "${said}" · clipboard "${clip}"`)
    await c2.close()
  }

  // ── d — a new account from "Save this to my ranch" ──
  {
    const c = await phone(390, 844)
    // Every save word painted on the way through, kept for the page after the hop to read back.
    await c.addInitScript(`(function(){ setInterval(function(){ try { var seen = JSON.parse(sessionStorage.getItem('__words') || '[]'); document.querySelectorAll('[data-audit="runout-carry-row"]').forEach(function (r) { var w = r.querySelector('[data-audit="save-word"]'); var s = r.getAttribute('data-kind') + ':' + ((w && w.innerText) || '').trim(); if (seen.indexOf(s) < 0) seen.push(s) }); var g = document.querySelector('[data-audit="global-save-status"]'); if (g && document.querySelector('[data-audit="runout-carry-row"]')) { var gs = 'strip:' + (getComputedStyle(g).visibility === 'hidden' || !(g.innerText || '').trim() ? 'down' : 'SHOWN'); if (seen.indexOf(gs) < 0) seen.push(gs) } sessionStorage.setItem('__words', JSON.stringify(seen)) } catch (e) {} }, 60) })()`)
    const pg = await c.newPage()
    const posts: string[] = []
    pg.on('request', r => { try { const p = new URL(r.url()).pathname; if (r.method() === 'POST' && WRITE_ROUTES.test(p)) posts.push(p) } catch { /* not a url */ } })
    const o = await open(pg)
    const day = await pg.locator('[data-audit="runout-answer"]').getAttribute('data-day').catch(() => null)
    const ranchDay = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' })
    const turnoutDay = `${Number(ranchDay.slice(0, 4)) + 1}-05-15`
    await type(pg, '[data-audit="runout-on-hand"]', '679'); await type(pg, '[data-audit="runout-per-day"]', '7')
    await pg.locator('[data-audit="runout-turnout"]').fill(turnoutDay)
    const signedOut = { line: await txt(pg, '[data-audit="runout-line"]'), turnout: await txt(pg, '[data-audit="runout-turnout-line"]'), date: await pg.locator('[data-audit="runout-answer"]').getAttribute('data-date').catch(() => null) }
    const worked = day ? firstMinute({ onHand: 679, perDay: 7, turnout: turnoutDay }, day) : null
    await pg.locator('[data-audit="runout-save"]').click().catch(() => {})
    await pg.waitForURL(u => u.pathname === '/signin', { timeout: 20_000 }).catch(() => {})
    await pg.locator('input[type="email"]').fill(FIRST_EMAIL).catch(() => {})
    await pg.locator('input[type="password"]').fill(`${randomUUID()}aA1!`).catch(() => {})
    await pg.locator('[data-audit="signin-submit"]').click().catch(() => {})
    const atSetup = await pg.waitForURL(u => u.pathname === '/setup', { timeout: 40_000 }).then(() => true).catch(() => false)
    await pg.locator('[data-audit="setup-name"]').fill(`${PREFIX} first minute`).catch(() => {})
    await pg.locator('[data-audit="setup-save"]').click().catch(() => {})
    const onHay = await pg.waitForURL(u => u.pathname === '/ranch/hay', { timeout: 60_000 }).then(() => true).catch(() => false)
    const stuck = onHay ? '' : `${new URL(pg.url()).pathname} · rows "${(await pg.locator('[data-audit="runout-carry"]').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)}" · error "${await txt(pg, '[data-audit="setup-error"]')}"`
    await pg.locator('[data-audit="hay-on-hand-number"]').first().waitFor({ timeout: 25_000 }).catch(() => {})
    const ranchName = await txt(pg, '[data-audit="header-ranch"]')
    const number = await txt(pg, '[data-audit="hay-on-hand-number"]')
    const usualLine = await txt(pg, '[data-audit="usual-line"]')
    const plan = await txt(pg, '[data-audit="turnout-expected"]')
    await pg.locator('[data-audit="hay-details"] summary').first().click({ timeout: 8_000 }).catch(() => {})
    await pg.locator('[data-audit="hay-run-out"]').first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => {})
    const runOut = await txt(pg, '[data-audit="hay-run-out"]')
    const words = await pg.evaluate(`JSON.parse(sessionStorage.getItem('__words') || '[]')`).catch(() => []) as string[]
    const keptAfter = await pg.evaluate(`localStorage.getItem(${JSON.stringify(KEY)})`).catch(() => 'unread') as string | null

    const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 })
    const uid = (users?.users ?? []).find(u => u.email === FIRST_EMAIL)?.id ?? ''
    await madeRanchInApp(admin, uid, `${PREFIX} first minute`)
    const { data: mem } = uid ? await admin.from('ranch_members').select('ranch_id, role').eq('user_id', uid) : { data: [] }
    const rid = ((mem ?? []) as { ranch_id: string; role: string }[])[0]?.ranch_id ?? ''
    const { data: ev } = rid ? await admin.from('events').select('type, payload').eq('ranch_id', rid).in('type', ['hay_inventory', 'usual_feeding', 'turnout', 'hay_fed']) : { data: [] }
    const rows = (ev ?? []) as { type: string; payload: Record<string, unknown> }[]
    const counts = rows.filter(r => r.type === 'hay_inventory'), usuals = rows.filter(r => r.type === 'usual_feeding'), turnouts = rows.filter(r => r.type === 'turnout')
    const onRanch = counts.length === 1 && counts[0].payload.bales === 679 && counts[0].payload.as_of === ranchDay
      && usuals.length === 1 && usuals[0].payload.bales === 7 && usuals[0].payload.every === 1 && usuals[0].payload.herd_lot_id == null && usuals[0].payload.from === ranchDay
      && turnouts.length === 1 && turnouts[0].payload.date === turnoutDay && rows.length === 3
    const stripDown = !words.includes('strip:SHOWN')
    const wordsOk = stripDown && words.length > 0 && words.filter(w => !w.startsWith('strip:')).every(w => { const s = w.split(':')[1]; return s === '' || FOUR.includes(s) }) && ['count', 'usual', 'turnout'].every(k => words.includes(`${k}:Sent`))
    const sameDate = !!signedOut.date && !!worked && signedOut.line === worked.line && runOut.startsWith(signedOut.line.replace(/\.$/, '')) && day === ranchDay
    const short = worked?.turnout ? worked.turnout.short : null

    record('67: a new account from "Save this to my ranch" — sign-up, name the ranch, and the three writes go through the existing doors, each with its own save word, then the hay page',
      o.status === 200 && atSetup && onHay && ranchName === `${PREFIX} first minute` && onRanch && wordsOk && posts.filter(p => p === '/api/setup').length === 1 && posts.filter(p => p === '/api/log').length === 1 && posts.filter(p => p === '/api/ranch/usual').length === 1 && posts.filter(p => p === '/api/ranch/turnout').length === 1,
      `setup ${atSetup ? 'reached' : 'NOT reached'} · ${onHay ? `hay page of "${ranchName}"` : `never reached the hay page (${stuck})`} · on the ranch: ${counts.length} count (${String(counts[0]?.payload.bales)} as of ${String(counts[0]?.payload.as_of)}), ${usuals.length} usual (${String(usuals[0]?.payload.bales)} every ${String(usuals[0]?.payload.every)}, bunch ${String(usuals[0]?.payload.herd_lot_id ?? 'none')}), ${turnouts.length} turnout (${String(turnouts[0]?.payload.date)}) · words painted: ${words.join(' ') || 'NONE SEEN'} · the receipt strip beside the rows: ${stripDown ? 'stood down' : 'SHOWN'} · posts ${posts.join(' ')}`)
    record('67: the hay page shows a count of 679, a usual of 7 and the SAME run-out date he saw signed out; the kept numbers are gone from the phone',
      onHay && /^679\b/.test(number) && /^7 bales\b/.test(usualLine) && /The usual/.test(usualLine) && sameDate && (short == null || plan.includes(`${short.toLocaleString('en-US')} bales short`)) && keptAfter === null,
      !onHay ? 'never reached the hay page — nothing read' : `signed out "${signedOut.line}" (phone's day ${day}) · hay page "${runOut}" (ranch day ${ranchDay}) · on hand "${number}" · usual "${usualLine}" · signed out "${signedOut.turnout}" · plan "${plan.slice(0, 140)}" · kept on the phone after: ${keptAfter === null ? 'nothing' : keptAfter}`)

    // Opened again signed in, on the ranch that now has hay on record: the same calculator, one line, and it writes nothing.
    const before = posts.length
    const o2 = await open(pg)
    const own = await txt(pg, '[data-audit="runout-own"]'), href = await pg.locator('[data-audit="runout-own"] a').first().getAttribute('href').catch(() => null)
    await type(pg, '[data-audit="runout-on-hand"]', '500'); await type(pg, '[data-audit="runout-per-day"]', '5')
    const line = await txt(pg, '[data-audit="runout-line"]')
    const saveButton = await pg.locator('[data-audit="runout-save"]').count(), refused = await pg.locator('[data-audit="runout-refused"]').count(), carry = await pg.locator('[data-audit="runout-carry"]').count()
    const tab = await pg.locator('nav a[href^="/runout"]').count()
    await pg.waitForTimeout(1_500)
    record('67: signed in, /runout is the same calculator with one line to the hay page — no Save button, not in the tabs, and it writes nothing',
      o2.status === 200 && own === "Your ranch's own number is on the hay page." && href === '/ranch/hay' && /^Runs out around /.test(line) && saveButton === 0 && refused === 0 && carry === 0 && tab === 0 && posts.length === before,
      `"${own}" → ${href} · "${line}" · Save buttons ${saveButton} · tabs to /runout ${tab} · writes ${posts.length - before}`)
    await c.close()
  }

  // ── e — signing in to a ranch that already exists: nothing written, said once ──
  {
    const { data: tr } = await admin.from('ranches').select('id').eq('name', 'Test Ranch').maybeSingle()
    const trId = (tr as { id: string } | null)?.id ?? ''
    const standing = async () => (await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', trId).in('type', ['hay_inventory', 'usual_feeding', 'turnout'])).count ?? -1
    const c = await phone(390, 844)
    const pg = await c.newPage()
    const posts: string[] = []
    pg.on('request', r => { try { const p = new URL(r.url()).pathname; if (r.method() === 'POST' && WRITE_ROUTES.test(p)) posts.push(p) } catch { /* not a url */ } })
    await open(pg)
    await type(pg, '[data-audit="runout-on-hand"]', '679'); await type(pg, '[data-audit="runout-per-day"]', '7')
    await pg.locator('[data-audit="runout-save"]').click().catch(() => {})
    await pg.waitForURL(u => u.pathname === '/signin', { timeout: 20_000 }).catch(() => {})
    const had = trId ? await standing() : -1
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: TEST_OWNER })
    await pg.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=${encodeURIComponent('/runout?keep=1')}`, { waitUntil: 'domcontentloaded' }).catch(() => {})
    await pg.waitForURL(u => u.pathname === '/runout', { timeout: 25_000 }).catch(() => {})
    await pg.locator('[data-audit="runout-refused"]').first().waitFor({ timeout: 20_000 }).catch(() => {})
    const ranch = await txt(pg, '[data-audit="header-ranch"]')
    const said = await txt(pg, '[data-audit="runout-refused"]')
    await pg.waitForTimeout(3_000)
    const kept = await pg.evaluate(`localStorage.getItem(${JSON.stringify(KEY)})`).catch(() => 'unread') as string | null
    const boxes = [await pg.locator('[data-audit="runout-on-hand"]').inputValue().catch(() => '?'), await pg.locator('[data-audit="runout-per-day"]').inputValue().catch(() => '?')]
    const has = trId ? await standing() : -2
    await open(pg)
    const again = await pg.locator('[data-audit="runout-refused"]').count()
    record('67: signing in to the Test Ranch with numbers kept writes nothing, says "Your ranch already has a hay record. Nothing was changed." once, and clears the numbers from the phone',
      /Test Ranch/.test(ranch) && said === REFUSED && posts.length === 0 && had >= 0 && has === had && kept === null && boxes.join(',') === ',' && again === 0,
      !/Test Ranch/.test(ranch) ? `not the Test Ranch (header reads "${ranch}", at ${new URL(pg.url()).pathname}) — nothing read` : `"${said}" · writes ${posts.length} · the ranch's hay counts, usuals and turnouts ${had} → ${has} · kept on the phone: ${kept === null ? 'nothing' : kept} · boxes "${boxes.join('" "')}" · said again on a second visit: ${again}`)
    await c.close()
  }

  // ── f — the front door ──
  {
    const c = await phone(390, 844)
    const pg = await c.newPage()
    await pg.goto('/pilot', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await pg.locator('[data-audit="pilot-try"]').waitFor({ timeout: 20_000 }).catch(() => {})
    const line = await txt(pg, '[data-audit="pilot-runout"]'), href = await pg.locator('[data-audit="pilot-runout"] a').first().getAttribute('href').catch(() => null)
    const y = async (sel: string) => (await pg.locator(sel).first().boundingBox().catch(() => null))?.y ?? -1
    const order = [await y('[data-audit="pilot-try"]'), await y('[data-audit="pilot-runout"]'), await y('[data-audit="pilot-county"]')]
    await pg.goto('/', { waitUntil: 'domcontentloaded' }).catch(() => {})
    await pg.locator('main[data-audit="morning"]').waitFor({ timeout: 20_000 }).catch(() => {})
    const morning = await pg.locator('[data-audit="morning-runout"]').count(), mLine = await txt(pg, '[data-audit="morning-runout"]'), mHref = await pg.locator('[data-audit="morning-runout"] a').first().getAttribute('href').catch(() => null)
    const mY = await y('[data-audit="morning-runout"]')
    const links = await pg.locator('main a[href="/runout"]').count()
    record('67: /pilot says "Or see how long your hay will last. Two numbers, no sign-up." under Try it with the county link still below it; the signed-out morning page has the line once, on its first screen',
      line === 'Or see how long your hay will last. Two numbers, no sign-up.' && href === '/runout' && order[0] >= 0 && order[0] < order[1] && order[1] < order[2]
        && morning === 1 && links === 1 && mLine === 'See how long your hay will last. Two numbers, no sign-up.' && mHref === '/runout' && mY >= 0 && mY < 844,
      `/pilot "${line}" → ${href} · Try it ${Math.round(order[0])} < line ${Math.round(order[1])} < county ${Math.round(order[2])} · morning page ${morning} line, ${links} link: "${mLine}" at ${Math.round(mY)} px`)
    await c.close()
  }

  // The SMOKE-FAST owner — a ranch that was not made in this visit and has no hay on record: no carry, nothing written.
  {
    const pg = await d.ownerCtx.newPage()
    const posts: string[] = []
    pg.on('request', r => { try { const p = new URL(r.url()).pathname; if (r.method() === 'POST' && WRITE_ROUTES.test(p)) posts.push(p) } catch { /* not a url */ } })
    const o = await open(pg)
    await type(pg, '[data-audit="runout-on-hand"]', '679'); await type(pg, '[data-audit="runout-per-day"]', '7')
    const line = await txt(pg, '[data-audit="runout-line"]'), day = await pg.locator('[data-audit="runout-answer"]').getAttribute('data-day').catch(() => null)
    await pg.waitForTimeout(1_500)
    await pg.evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`).catch(() => {})
    record('67: on a signed-in ranch the calculator answers from the phone\'s day and sends nothing to the ranch', o.status === 200 && !!day && day === phoneDay() && /^Runs out around /.test(line) && posts.length === 0, `phone's day ${day} · "${line}" · writes ${posts.length}`)
    await pg.close()
  }
}
