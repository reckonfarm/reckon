// ─── Markets smoke (Block 2.5) — the honesty rules, checked on a deployed build ─
//
// Synthetic member (own SMOKE-MARKETS ranch, home county 30069, one lot of
// 300 steers at 550 lb) opens the Markets view and the herd page. Checks:
//   • every auction figure carries a barn scope label, never a county name
//   • match labels present; a thin reference shows a range, not cents
//   • the sensitivity line is exact: 300 × 550 / 100 = $1,650 per $1/cwt
//   • culls listed under "slaughter prices, not breeding value"
//   • the history card renders with date ticks and the points-only copy
//   • "Where I sell" pin: PATCH → reload → "Where you sell — Miles City"
//   • event markers and Since-you-last-checked SKIP until migration 048
//   • Phase A5: unit in the heading and beside every price; head count beneath at meta; no essay
//   • Phase A4: three radii, no shadows in main, 48 px links/buttons, 52 px LFP disclosure with Show/Hide, header targets
//   • Phase A3: a real action fully inside the first viewport at 390×844 and 1440×900; caption above the image
//   • Phase A2: one left edge at 390 and 1440; no FIPS in the heading; resting control + chooser with Cancel
//   • Phase A1: from the painted page — no text under 14 px, no pair under 4.5:1, nav/answers ≥ 7:1
//   • Block 2.6I: every price-bearing component links to its USDA AMS report (shared evidence line)
//   • Block 2.6H: point roles/labels, sizes by head, 48 px strip + Previous/Next, keyboard, list
//   • Block 2.6D: no displayed "as of" date exceeds today (five counties, Today view)
//   • Block 2.6C: LRP hero follows the picked term; chips read date · weeks; no monotonic claim
//   • Block 2.6F: event chips carry years, run chronologically, in-period only by default
//   • Block 7.3: there is no carried-forward toggle — points only, one honest sentence
//   • Block 2.6B: chart title unit = axis unit for every view × measure
//   • Block 2.6A: Potter TX, Custer NE, Polk IA, Lane OR (signed out) never show a
//     "Nearby" label; the no-coverage sentence and a Nearby label never co-occur
// Teardown before and after. Exit 1 on any FAIL.
//
//   BASE=https://<preview>.vercel.app npx tsx scripts/smoke-markets.ts

import { guardWorktree, suiteIdentity } from './lib/suite-guard'
import { readFileSync, existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { chromium, type Page, type BrowserContext } from '@playwright/test'
import { TEXT_AUDIT, type TextAudit } from './lib/text-audit'
import { FRESH_DAYS } from '../lib/barn-geo'
import { resolveDefaultGrazingWindow } from '../lib/grazing-window'

function loadEnv() {
  for (const f of ['.env', '.env.local', 'e2e/.env.e2e']) {
    const path = resolve(process.cwd(), f)
    if (!existsSync(path)) continue
    for (const line of readFileSync(path, 'utf8').split('\n')) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
      if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
    }
  }
}
loadEnv()
guardWorktree('smoke-markets')
const BASE = process.env.BASE ?? 'https://www.dryline.farm'
const BYPASS = BASE.includes('vercel.app') ? process.env.VERCEL_BYPASS : undefined
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
const EMAIL = 'smoke-markets@dryline.farm'
const PREFIX = 'SMOKE-MARKETS'
let steerId = '', heiferId = ''   // Block 40
const HOME_FIPS = '30069'
const results: { check: string; pass: boolean; detail: string; skip?: boolean }[] = []
const record = (check: string, pass: boolean, detail = '') => { results.push({ check, pass, detail }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${check}${detail ? ` — ${detail}` : ''}`) }
const skip = (check: string, detail: string) => { results.push({ check, pass: true, detail, skip: true }); console.log(`SKIP  ${check} — ${detail}`) }
let userId = ''

async function teardown(label: string) {
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 })
  const ids = (users?.users ?? []).filter(u => u.email === EMAIL).map(u => u.id)
  let n = 0
  if (ids.length) {
    for (const t of ['events', 'places', 'operation_profiles', 'ranch_members']) n += (await admin.from(t).delete().in('user_id', ids).select('user_id')).data?.length ?? 0
    n += (await admin.from('herd_lots').delete().in('created_by', ids).select('id')).data?.length ?? 0
    n += (await admin.from('profiles').delete().in('id', ids).select('id')).data?.length ?? 0
  }
  n += (await admin.from('ranches').delete().like('name', `${PREFIX}%`).select('id')).data?.length ?? 0
  for (const id of ids) { await admin.auth.admin.deleteUser(id); n++ }
  console.log(`teardown (${label}): removed ${n}`)
}

async function seed() {
  const { data: created, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true })
  if (error || !created.user) throw new Error(`createUser: ${error?.message}`)
  userId = created.user.id
  const { data: ranch } = await admin.from('ranches').insert({ name: `${PREFIX} ranch` }).select('id').single()
  await admin.from('ranch_members').insert({ ranch_id: ranch!.id, user_id: userId, role: 'owner' })
  await admin.from('profiles').upsert({ id: userId, email: EMAIL, home_county_fips: HOME_FIPS })
  const { error: pErr } = await admin.from('operation_profiles').insert({ user_id: userId, ranch_id: ranch!.id, county_fips: HOME_FIPS })
  if (pErr) throw new Error(`profile: ${pErr.message}`)
  const { data: steerRow, error: lErr } = await admin.from('herd_lots').insert({ ranch_id: ranch!.id, class: 'steers', head_count: 300, avg_weight: 550, weight_unit: 'lb', created_by: userId, updated_by: userId }).select('id').single()
  if (lErr) throw new Error(`herd lot: ${lErr.message}`)
  // Block 6B: a replacement-heifer lot with its purpose set (055) — the basis line must name a feeder reference, not a breeding value.
  const { data: heiferRow, error: hErr } = await admin.from('herd_lots').insert({ ranch_id: ranch!.id, class: 'heifers', name: 'Replacement heifers', head_count: 40, avg_weight: 600, weight_unit: 'lb', purpose: 'replacements', created_by: userId, updated_by: userId }).select('id').single()
  if (hErr) throw new Error(`heifer lot: ${hErr.message}`)
  // Block 40: Markets prices the bunches the ranch follows — both, for the rest of the suite.
  steerId = String((steerRow as { id?: string } | null)?.id ?? ''); heiferId = String((heiferRow as { id?: string } | null)?.id ?? '')
  const { error: fErr } = await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId] } }).eq('ranch_id', ranch!.id)
  if (fErr) throw new Error(`followed: ${fErr.message}`)
}

// Block 7: the chart's controls live behind two disclosures — open both before touching a radio.
async function openChartControls(page: Page) {
  // 7C: "Change cattle" is gone — the lot select at the top of the page drives
  // class and weight band. Compare and settings is the chart's only disclosure.
  for (const a of ['compare-settings']) {
    const b = page.locator(`[data-audit="${a}"]`).first()
    if (await b.count() && (await b.getAttribute('aria-expanded')) !== 'true') await b.click()
  }
}
// Block 7: price protection's calculator sits behind a disclosure.
async function openPriceProtection(page: Page) {
  const d = page.locator('[data-audit="price-protection-more"]').first()
  if (await d.count() && (await d.getAttribute('data-open')) !== 'true') await page.locator('[data-audit="price-protection-more-summary"]').first().click()
}

// One magic link per RUN, not per browser context. Six contexts each verifying a
// fresh link for the same address tripped the sign-in rate limit whenever two runs
// followed each other (2026-09-24: the sixth sign-in landed on /signin and the run
// crashed, twice). The first context signs in; every later one is handed its
// cookies — the session is cookie-bound, so the app cannot tell the difference.
let sessionCookies: Awaited<ReturnType<BrowserContext['cookies']>> | null = null
async function signIn(ctx: BrowserContext): Promise<Page> {
  const page = await ctx.newPage()
  if (sessionCookies) {
    await ctx.addCookies(sessionCookies)
  } else {
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL })
    await page.goto(`/auth/callback?token_hash=${link.data!.properties!.hashed_token}&type=magiclink&next=/dashboard`, { waitUntil: 'domcontentloaded' })
    await page.waitForURL(u => u.pathname.startsWith('/today') || u.pathname.startsWith('/dashboard'), { timeout: 15_000 }).catch(() => {})
  }
  await page.goto('/today', { waitUntil: 'domcontentloaded' })   // Block 6A: the signed-in home
  await page.locator('header [data-audit="account-button"]').waitFor({ state: 'attached', timeout: 30_000 })   // Block 6A: the email lives on /account
  if (!sessionCookies) sessionCookies = await ctx.cookies()
  return page
}

const text = async (page: Page, sel = 'main') => (await page.locator(sel).first().innerText().catch(() => '')).replace(/\s+/g, ' ')

// A Ctrl-C or a kill mid-run still tears the fixture down (a hard kill cannot be
// caught; scripts/teardown-fixtures.ts sweeps whatever a hard kill leaves).
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, async () => { try { await teardown(`on ${sig}`) } catch {} ; process.exit(130) })

async function main() {
  console.log(`\nDryline — markets smoke  (${BASE})\n`)
  await teardown('pre-run')
  await seed()
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 420, height: 900 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
  try {
    const page = await signIn(ctx)
    await page.goto(`/dashboard?fips=${HOME_FIPS}&view=markets`, { waitUntil: 'domcontentloaded' })
    await page.getByText('Auction reference', { exact: true }).waitFor({ timeout: 30_000 }).catch(() => {})
    await page.locator('[data-audit="compare-settings"]').first().waitFor({ timeout: 45_000 }).catch(() => {})   // Block 7: the chart's controls sit behind disclosures
    await openChartControls(page)
    await page.getByText(/Points are reported sales/).first().waitFor({ timeout: 15_000 }).catch(() => {})
    await page.getByText(/Every \$1\/cwt/).first().waitFor({ timeout: 15_000 }).catch(() => {})
    // The chart card is server-rendered before it is hydrated; a click that lands in
    // between is dropped. Wait for the network to go quiet and a beat more.
    await page.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
    await page.waitForTimeout(1500)
    const body = await text(page)

    record('A2: auction figures carry a barn scope label', /(Local report|Preferred sale barn) — (Billings|Miles City)/.test(body), (body.match(/(Local report|Preferred sale barn) — [A-Za-z ]+/) ?? [''])[0])
    record('A2: no county name attached to an auction figure', !/Petroleum (County )?auction/.test(body) && !/County auction/.test(body))
    // Block 40: the other-classes board (A3/A5's auction rows and cull boards) came off Markets — nothing there was tied to a followed bunch.
    record('40: no other-classes board, no national context, no barn-level since lines on Markets', (await page.locator('[data-audit="auction-card"], [data-audit="broader-context"], [data-audit="market-since"]').count()) === 0 && !/Other cattle markets|Beyond your barn/.test(body))
    // Block 2.6G — never "range" beside a single price.
    record('2.6G: no "range shown" and no collapsed range ($X–$X) anywhere', !/range shown/i.test(body) && !/\$(\d+)–\$?\1\b/.test(body), (body.match(/\$(\d+)–\$?\1\b/) ?? [''])[0])
    record('A4: sensitivity line is exact for 300 head × 550 lb', /Every \$1\/cwt move is \$1,650/.test(body), (body.match(/Every \$1\/cwt move is \$[\d,]+[^.]*\./) ?? [''])[0])
    record('B3: history card renders, points only', /Selected cattle/i.test(body) && /Points are reported sales/i.test(body))
    // ── Block B — Markets paints its numbers before its chart ─────────────────
    // The numbers and the bunch values are the point; the chart is context. Read
    // off the stream as the member: the bunch value's segment must come before
    // the history card's, the chart in a boundary of its own, and the space
    // held for the chart must arrive with the numbers. Then the painted page:
    // the card stands in exactly the space that was held, so nothing below it
    // moved when it landed.
    {
      const cookie = (await ctx.cookies()).map(c => `${c.name}=${c.value}`).join('; ')
      const tB = performance.now()
      const resB = await fetch(`${BASE}/markets`, { headers: { cookie, ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}) }, redirect: 'manual' })
      const firstByte = performance.now() - tB
      let html = '', numbersAt = -1, chartAt = -1
      const reader = resB.body!.getReader(); const dec = new TextDecoder()
      while (true) {
        const { value, done } = await reader.read(); if (done) break
        html += dec.decode(value, { stream: true }); const t = performance.now() - tB
        if (numbersAt < 0 && /data-audit="lot-value"/.test(html)) numbersAt = t
        if (chartAt < 0 && /data-audit="history-card"[\s>]/.test(html)) chartAt = t
      }
      const segs = html.split(/<div hidden id="S:([0-9a-z]+)">/)   // React numbers boundaries in base 36
      const segOrder = (re: RegExp) => { for (let i = 2; i < segs.length; i += 2) if (re.test(segs[i])) return { id: segs[i - 1], order: (i - 2) / 2 }; return null }
      const numbers = segOrder(/data-audit="lot-value"/), chart = segOrder(/data-audit="history-card"[\s>]/), hold = segOrder(/data-audit="history-card-hold"/)
      const ours = resB.status === 200 && /data-audit="markets-title"/.test(html)
      record('Block B: the numbers stream before the chart — the bunch value\'s segment first, the chart in a boundary of its own, its held space arriving with the numbers',
        ours && numbers !== null && chart !== null && hold !== null && numbers.id !== chart.id && numbers.order < chart.order && hold.id === numbers.id,
        `${ours ? 'our page' : `NOT our page (status ${resB.status})`} · first byte ${firstByte.toFixed(0)} ms · numbers at ${numbersAt.toFixed(0)} ms (segment ${numbers?.id}) · chart at ${chartAt.toFixed(0)} ms (segment ${chart?.id}) · hold with numbers ${hold !== null && hold.id === numbers?.id}`)
      const HOLD = 767   // MarketsHistoryHold — the history card's painted box at 390 wide, measured 2026-10-06
      const bctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
      const bp = await signIn(bctx)
      await bp.goto('/markets', { waitUntil: 'domcontentloaded' })
      await bp.locator('[data-audit="history-card"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      await bp.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
      await bp.waitForTimeout(800)
      const painted = await bp.evaluate(`(function(){ var c = document.querySelector('[data-audit="history-card"]'); var v = document.querySelector('[data-audit="lot-value"]'); var n = performance.getEntriesByType('navigation')[0] || {}; return { card: c ? c.getBoundingClientRect().height : -1, value: v ? v.innerText.trim() : '', ttfb: n.responseStart || 0 } })()`) as { card: number; value: string; ttfb: number }
      record('Block B: painted — the history card stands in exactly the space held for it, under the bunch value',
        Math.abs(painted.card - HOLD) <= 1.5 && /\$[\d,]+/.test(painted.value) && painted.ttfb < 1000,
        `card ${painted.card.toFixed(1)} px vs held ${HOLD} · bunch value "${painted.value}" · first byte ${painted.ttfb.toFixed(0)} ms`)
      await bctx.close()
    }
    // Block 2.6E — steps default OFF and the copy follows the state.
    const cattleCard = page.locator('[data-audit="history-card"]').first()   // the cattle chart; the Market-context instance is the second
    // Block 7.3 — the carried-forward toggle is gone. What must be true now is
    // that no control offers to draw between sales, and the copy says so once.
    const stepCopy = cattleCard.locator('[data-audit="step-copy"]')
    // ── 7.2: no gain without a real baseline ───────────────────────────────
    // The aggregate "Your comparison over time / ▲ $N since {date}" is gone:
    // herd_estimate_history stores one summed ranch total per day across unlike
    // purposes, and Test Ranch's Sep 10 row was total_value 0 (every priced lot
    // thin), which the old code differenced into a $481,564 gain. Per-lot
    // "what changed" stays, because it compares like with like.
    record('7.2: no aggregate herd-value change line anywhere', !/Your comparison over time/i.test(body), (body.match(/.{0,50}comparison over time.{0,50}/i) ?? ['absent'])[0])
    record('7.2: no ranch-total dollar gain "since" a date', !/[▲▼]\s*\$[\d,]+\s+since/.test(body), (body.match(/[▲▼]\s*\$[\d,]+\s+since[^·]{0,30}/) ?? ['absent'])[0])
    // 7C: the section is "What changed" (merged with the since-you-last-checked
    // lines) and a row names its barn ONLY when that barn is not the page's, so
    // "/cwt at " is no longer the right proof. What must survive is the per-lot
    // line itself — like compared with like, one lot at a time.
    record('7.2/7C/12.10: per-lot what-changed survives under "Changes since you checked", one labeled market-reference line per lot', /CHANGES SINCE YOU CHECKED/i.test(body) && /Market reference: /.test(body), (body.match(/Market reference:[^·]{0,60}/) ?? [''])[0])
    record('7.3: no carried-forward control anywhere on Markets', (await page.getByRole('button', { name: /carried-forward/i }).count()) === 0)
    record('7.3: the chart says points only, in one state', /Points are reported sales\. Nothing is drawn between them/.test((await stepCopy.innerText()).replace(/\s+/g, ' ')) && !/Dashed steps/.test(await stepCopy.innerText()), (await stepCopy.innerText()).replace(/\s+/g, ' ').slice(0, 80))
    record('B4: honest framing on a short spine', /History begins .*no prior year to compare yet/.test(body) || /Prior year in gray/.test(body))
    record('B5: no correlation number anywhere', !/R²|R\^2|correlation|explains \d+%/i.test(body))
    const svgPoints = await page.locator('svg circle').count()
    record('B3: observations render as points', svgPoints > 0, `${svgPoints} circles`)

    // ── Block 2.6B — title unit = axis unit in every view × measure ──
    // The chart title and the "Vertical axis · …" caption read the same `unit`;
    // this walks every combination and checks the two RENDERED strings agree.
    // Block 6B: period and comparison are separate controls. Block 40: the Corn
    // context chart came off Markets with the rest of the national context.
    await openChartControls(page)
    for (const v of ['This year', '12 mo'] as const) {
      await page.getByRole('radio', { name: v, exact: true }).click()
      for (const m of ['$/cwt', '$/head', 'My lot'] as const) {
        if (await page.getByRole('radio', { name: m, exact: true }).count() === 0) {
          await openChartControls(page)
          await page.getByRole('radio', { name: m, exact: true }).waitFor({ timeout: 5_000 }).catch(() => {})
        }
        await page.getByRole('radio', { name: m, exact: true }).click()
        await page.locator('[data-audit="chart-title"]').first().waitFor({ timeout: 10_000 }).catch(() => {})
        const titles = (await page.locator('[data-audit="chart-title"]').allInnerTexts()).map(t => t.trim())
        // Block 7: the unit lives in the chart heading; the separate "Vertical axis" paragraph is gone.
        const agree = titles.length > 0 && titles.every(t => /(\$\/cwt|\$\/head at \d+ lb|value of .+|\$\/bu)$/.test(t)) && !/Vertical axis/.test(await text(page))
        record(`2.6B ${v} × ${m}: the unit is in every chart heading, and no axis paragraph`, agree, titles.map(t => `"${t.split(' · ').slice(-1)[0]}"`).join('; '))
      }
    }
    await page.getByRole('radio', { name: '$/cwt', exact: true }).click()
    await page.getByRole('radio', { name: 'This year', exact: true }).click()
    // ── Block 6B — three independent controls: changing one never resets the others ──
    {
      await page.getByRole('radio', { name: 'National', exact: true }).click()
      await page.getByRole('radio', { name: '12 mo', exact: true }).click()
      const natStill = await page.getByRole('radio', { name: 'National', exact: true }).getAttribute('aria-checked')
      const title12 = (await page.locator('[data-audit="chart-title"]').first().innerText()).trim()
      // 7C: CLASS IS NO LONGER A CHART CONTROL. The Steers/Heifers chips went
      // with "Change cattle" — the lot select at the top of the page drives the
      // chart's class and weight band (6I). The independence rule is unchanged
      // and still worth checking; the third control is now Measure, which moved
      // into Compare and settings rather than being cut with the chips.
      await page.getByRole('radio', { name: '$/head', exact: true }).click()
      const natAfterMeasure = await page.getByRole('radio', { name: 'National', exact: true }).getAttribute('aria-checked')
      const periodAfterMeasure = await page.getByRole('radio', { name: '12 mo', exact: true }).getAttribute('aria-checked')
      const classChips = await page.getByRole('radio', { name: 'Heifers', exact: true }).count()
      const legend = await page.locator('[data-audit="dot-legend"]').first().innerText().catch(() => '')
      record('6B/7C: period · comparison · measure are independent — National survives a period change, both survive a measure change; class is the lot select\'s, not a chart chip; the legend names open dots', natStill === 'true' && natAfterMeasure === 'true' && periodAfterMeasure === 'true' && classChips === 0 && /national/i.test(title12) && /Each dot is a reported sale; open dots have fewer than 20 head/.test(legend), `title "${title12}" · class chips ${classChips} · legend "${legend}"`)
      await page.getByRole('radio', { name: '$/cwt', exact: true }).click()
      await page.getByRole('radio', { name: 'Local', exact: true }).click()
      await page.getByRole('radio', { name: 'This year', exact: true }).click()
    }

    // ── Block 2.6H — points, the selection strip, the sheet, keyboard, the list ──
    {
      await page.getByRole('radio', { name: 'This year', exact: true }).click()
      await page.locator('[data-audit="selection-strip"]').first().waitFor({ timeout: 10_000 }).catch(() => {})
      const pts = await page.evaluate(`(function(){
        return Array.from((document.querySelector('[data-audit="history-card"]') || document).querySelectorAll('[data-audit="chart"] [data-audit="point"]')).map(function(g){
          var c = g.querySelectorAll('circle'); var dot = c[c.length - 1];
          return { role: g.getAttribute('role'), tab: g.getAttribute('tabindex'), label: g.getAttribute('aria-label') || '', r: parseFloat(dot.getAttribute('r')), sw: parseFloat(dot.getAttribute('stroke-width')), fill: dot.getAttribute('fill') };
        });
      })()`) as { role: string | null; tab: string | null; label: string; r: number; sw: number; fill: string }[]
      record('2.6H: every point group has role, tabindex, and a text label', pts.length > 0 && pts.every(x => x.role === 'button' && x.tab === '0' && /^Sale [A-Z][a-z]{2} \d{1,2}, \d{4} · \$/.test(x.label)), pts[0]?.label ?? 'no points')
      record('2.6H: point size is 8 / 12 / 16 px by head with a 2 px outline; thin points are open', pts.length > 0 && pts.every(x => [4, 6, 8].includes(x.r) && x.sw === 2 && (x.r !== 4 || x.fill === '#FFFFFF')), [...new Set(pts.map(x => `${x.r * 2}px`))].join(', '))
      const strip = page.locator('[data-audit="selection-strip"]').first()
      await strip.scrollIntoViewIfNeeded().catch(() => {})
      const sb = await strip.boundingBox()
      record('2.6H: a 48 px selection strip under the chart (role slider)', !!sb && sb.height >= 48 && (await strip.getAttribute('role')) === 'slider', `${sb?.height ?? 0}px`)
      if (sb) {
        await strip.click({ position: { x: sb.width * 0.3, y: sb.height / 2 } })
        const sheet = page.locator('[data-audit="point-sheet"]')
        await sheet.waitFor({ timeout: 5_000 }).catch(() => {})
        const opened = await sheet.isVisible().catch(() => false)
        const first = opened ? (await sheet.innerText()).match(/sale ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1] : undefined
        const nb = await page.locator('[data-audit="point-next"]').first().boundingBox({ timeout: 3_000 }).catch(() => null), pb = await page.locator('[data-audit="point-prev"]').first().boundingBox({ timeout: 3_000 }).catch(() => null)
        record('2.6H: tapping the strip picks the nearest sale and opens the sheet with 48 px Previous / Next', opened && !!nb && nb.height >= 48 && !!pb && pb.height >= 48, `${first ?? 'no sheet'} · next ${nb?.height ?? 0}px · prev ${pb?.height ?? 0}px`)
        const nextBtn = page.locator('[data-audit="point-next"]').first()
        if (opened && !(await nextBtn.isDisabled())) {
          await nextBtn.click()
          const second = (await sheet.innerText()).match(/sale ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1]
          record('2.6H: Next walks to the following sale', !!second && second !== first && Date.parse(second) > Date.parse(first!), `${first} → ${second}`)
        } else skip('2.6H: Next walks to the following sale', 'only one sale on the chart')
        await page.getByRole('button', { name: 'Close', exact: true }).first().click().catch(() => {})
      }
      // Keyboard: Enter on a focused point opens the sheet; ArrowRight moves the pick.
      const firstPt = page.locator('[data-audit="history-card"]').first().locator('[data-audit="chart"] [data-audit="point"]').first()
      await firstPt.focus()
      await page.keyboard.press('Enter')
      const kSheet = page.locator('[data-audit="point-sheet"]')
      await kSheet.waitFor({ timeout: 5_000 }).catch(() => {})
      await page.waitForTimeout(300)
      const k1 = (await kSheet.innerText().catch(() => '')).match(/sale ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1]
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(300)
      const k2 = (await kSheet.innerText().catch(() => '')).match(/sale ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1]
      await page.keyboard.press('ArrowRight')
      await page.waitForTimeout(300)
      const k3 = (await kSheet.innerText().catch(() => '')).match(/sale ([A-Z][a-z]{2} \d{1,2}, \d{4})/)?.[1]
      record('2.6H: Enter picks the focused point; ArrowRight walks sale by sale', !!k1 && !!k2 && !!k3 && (pts.length === 1 || (k2 !== k1 && (pts.length === 2 || k3 !== k2))), `${k1 ?? '∅'} → ${k2 ?? '∅'} → ${k3 ?? '∅'}`)
      await page.getByRole('button', { name: 'Close', exact: true }).first().click().catch(() => {})
      // The list: one 48 px row per sale, in date order.
      await page.getByRole('radio', { name: /^Sales \(\d+\)$/ }).first().click()   // Block 7: Chart | Sales, two views of one section
      const rows = page.locator('[data-audit="sales-list"] li button')
      const n = await rows.count()
      const heights = await page.evaluate(`Array.from(document.querySelectorAll('[data-audit="sales-list"] li button')).map(function(e){ return e.getBoundingClientRect().height })`) as number[]
      const dates = (await rows.allInnerTexts()).map(t => Date.parse(t.match(/[A-Z][a-z]{2} \d{1,2}, \d{4}/)?.[0] ?? ''))
      record('2.6H: the Sales view — one 48 px row per point, chronological, focusable', n === pts.length && heights.every(h => h >= 48) && dates.every((d, i) => i === 0 || d >= dates[i - 1]), `${n} rows · min ${Math.min(...heights)}px`)
      await page.getByRole('radio', { name: 'Chart', exact: true }).first().click()
    }

    // ── Block 2.6I — every price-bearing component links to its report ──
    {
      const linkIn = async (sel: string) => page.locator(`${sel} [data-audit="report-link"]`).count()
      // 7C CHANGED THIS INVARIANT. 2.6I said every price-bearing component links
      // to its report, which produced seven links to one report and six copies
      // of one evidence line. The rule is now: the page states its evidence
      // ONCE, in the reported-sale block, and that block carries the link. A
      // picked sale is a DIFFERENT sale and still carries its own — that part
      // of 2.6I is untouched and checked below.
      const saleLinks = await linkIn('[data-audit="reported-sale"]')
      const pageLinks = await page.locator('[data-audit="report-link"]').count()
      const evidenceLines = await page.locator('[data-audit="report-evidence"]').count()
      record('2.6I/7C: the reported-sale block links to its report', saleLinks === 1, `${saleLinks} link(s) in the block`)
      record('2.6I/7C: the page states that report ONCE — one link on load, no repeated evidence line', pageLinks === 1 && evidenceLines === 0, `${pageLinks} report link(s) page-wide · ${evidenceLines} repeated evidence line(s)`)
      await page.locator('[data-audit="history-card"]').first().locator('[data-audit="chart"] [data-audit="point"]').first().focus(); await page.keyboard.press('Enter')
      const sheetLinks = await linkIn('[data-audit="point-sheet"]')
      record('2.6I: a picked point links to its report', sheetLinks >= 1, `${sheetLinks} link(s)`)
      const sheetEvidence = (await page.locator('[data-audit="point-sheet"] [data-audit="report-evidence"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
      record('2.6I: the evidence line reads "Barn · Mon D · Reference sale: N head · Report ↗"', /^.+ · [A-Z][a-z]{2} \d{1,2} · Reference sale: [\d,]+ head( · rev \d+)? · Report ↗$/.test(sheetEvidence), sheetEvidence)
      await page.getByRole('button', { name: 'Close', exact: true }).first().click().catch(() => {})
      const hrefs = await page.evaluate(`Array.from(document.querySelectorAll('[data-audit="report-link"]')).map(function(e){ return e.getAttribute('href') })`) as string[]
      record('2.6I: every report link points at the USDA AMS report page for its slug', hrefs.length > 0 && hrefs.every(h => /^https:\/\/mymarketnews\.ams\.usda\.gov\/viewReport\/\d+$/.test(h)), [...new Set(hrefs)].join(' '))
      record('2.6I: no bare "USDA AMS report N" text is left on the page', !/USDA AMS report \d+/.test(await text(page)))
      const probe = await page.request.get(hrefs[0] ?? 'https://mymarketnews.ams.usda.gov/viewReport/1777', { timeout: 20_000 }).catch(() => null)
      if (probe && probe.status() === 200) record('2.6I: the report page answers 200', true, hrefs[0])
      else skip('2.6I: the report page answers 200', `USDA answered ${probe ? probe.status() : 'no response'} — their platform, not ours (eWAPS maintenance on 2026-09-06)`)
    }

    // ── Block 2.6C — the LRP hero follows the picked term; chips are unambiguous ──
    await openPriceProtection(page)
    if (await page.locator('[data-audit="lrp-hero"]').count() === 0) skip('2.6C: LRP card', 'LRP card not in an ok state')
    else {
      const lrpText = await text(page, '[data-audit="lrp-hero"] >> xpath=ancestor::*[contains(@class,"rounded")][1]').catch(() => '')
      record('2.6C: the monotonic sentence is gone', !/Longer coverage = lower floor/.test(body) && !/Longer coverage = lower floor/.test(lrpText))
      const terms = page.locator('[data-audit="lrp-term"]')   // Block 6B: the options of the labeled date select
      const labels = (await terms.evaluateAll(els => els.map(e => (e.textContent ?? '').trim())))
      record('2.6C: every endorsement option reads "Mon D, YYYY · N wk" and no two read the same', labels.length > 0 && labels.every(l => /^[A-Z][a-z]{2} \d{1,2}, \d{4} · \d+ wk$/.test(l)) && new Set(labels).size === labels.length, labels.slice(0, 4).join(' | '))
      const idx = Math.min(labels.length - 1, 2)
      const chip = terms.nth(idx)
      const floor = await chip.getAttribute('data-floor'), weeks = await chip.getAttribute('data-weeks')
      await page.locator('[data-audit="lrp-term-select"]').selectOption({ index: idx + 1 })   // index 0 is the default endorsement
      const hero = (await page.locator('[data-audit="lrp-hero"]').innerText()).replace(/\s+/g, ' ').trim()
      const sub = await page.locator('[data-audit="lrp-subline"]').innerText()
      record('2.6C: picking a term moves the headline with it', hero.startsWith(`$${floor}`) && new RegExp(`${weeks}-wk endorsement`).test(sub), `${labels[idx]} → ${hero} · ${sub.trim()}`)
      await page.locator('[data-audit="lrp-term-select"]').selectOption({ index: 0 })
    }

    // Event markers + Since (need migration 048)
    const { error: evErr } = await admin.from('market_events').select('id').limit(1)
    if (evErr) skip('B6/B7: event markers and Since you last checked', `migration 048 not applied (${evErr.message.slice(0, 50)})`)
    else {
      await openChartControls(page)
      const evToggle = page.locator('[data-audit="events-toggle"]').first()
      if ((await evToggle.getAttribute('aria-pressed')) !== 'true') await evToggle.click()
      record('B6 / Block 7: dated events are off by default and live in Compare and settings — one toggle shows the markers and their chips', (await evToggle.count()) === 1 && (await evToggle.getAttribute('aria-pressed')) === 'true', (await evToggle.innerText()).trim())
      // Block 2.6F — years on every closed chip, chronological, only in-period by default.
      const chips = (await page.locator('[data-audit="event-chip"]').allInnerTexts()).map(t => t.replace(/^▾\s*/, '').trim())
      const chipDates = chips.map(t => Date.parse(t))
      record('2.6F: every closed event chip carries its year', chips.length > 0 && chips.every(t => /\b\d{4}$/.test(t)), chips.join(' | '))
      record('2.6F: event chips run in date order', chipDates.every((d, i) => i === 0 || d >= chipDates[i - 1]))
      // The chart's dashed marker lines are filtered by the same period as the chips:
      // chips shown = markers drawn is the fact that the default list is in-period.
      const markers = await page.locator('[data-audit="history-card"]').first().locator('[data-audit="chart"] .recharts-reference-line').count()
      record('2.6F: default chips are the events on the chart; the rest sit behind a disclosure', chips.length === markers && (await page.locator('[data-audit="event-more"]').count()) === 1, `${chips.length} chips · ${markers} markers · ${(await page.locator('[data-audit="event-more"]').allInnerTexts()).join('') || 'no disclosure'}`)
      await page.locator('[data-audit="event-more"]').click().catch(() => {})
      const outside = (await page.locator('[data-audit="event-outside"] [data-audit="event-chip"]').allInnerTexts()).map(t => t.replace(/^▾\s*/, '').trim())
      record('2.6F: the disclosure opens the out-of-period events, dated with years', outside.length > 0 && outside.every(t => /\b\d{4}$/.test(t)), outside.join(' | '))
      await page.locator('[data-audit="event-more"]').click().catch(() => {})
    }

    // Where I sell pin (needs migration 046).
    //
    // The pin only resolves to scope 'pinned' — the only state that prints
    // "Preferred sale barn — Miles City" — while that barn's newest MARS report
    // is inside FRESH_DAYS. It is real USDA data on a real sale calendar, so a
    // barn that has not sold in a fortnight legitimately stops being the
    // reference, and the page correctly falls back to the nearest fresh one.
    //
    // This check therefore had a data dependency it never declared: it passed
    // only on days Miles City happened to be fresh. It went red on 2026-09-12
    // with a report dated 2026-09-01 — eleven days, one past the window — after
    // passing on 2026-09-11 at exactly ten. That is the barn's sale calendar,
    // not a regression, and a suite that reports it as a failure is crying wolf
    // about USDA's schedule. Freshness is checked first and the check SKIPS when
    // the pin cannot resolve, naming the report date so the reason is legible.
    const PIN_SLUG = '1773'
    const { data: pinRows } = await admin.from('mars_price_history')
      .select('report_date').eq('slug_id', PIN_SLUG)
      .order('report_date', { ascending: false }).limit(1)
    const pinDate = (pinRows ?? [])[0]?.report_date as string | undefined
    // FRESH_DAYS and this arithmetic are lib/barn-geo.ts's own — the constant
    // is imported, and the age is midnight-anchored and floored exactly as
    // ageDays() does there. A guard that re-derives the app's rule gets to be
    // wrong in its own way: the first cut anchored at noon, came out a day
    // short of the app on the very case it was written for, and let the check
    // fail anyway.
    const pinAge = pinDate ? Math.floor((Date.now() - Date.parse(`${pinDate}T00:00:00Z`)) / 86_400_000) : Infinity
    const pin = await page.request.patch('/api/operation-profile', { data: { sell_barn_slug: PIN_SLUG } })
    if (pin.status() === 503 || pin.status() === 500) skip('A2: Where I sell pin', `PATCH ${pin.status()} — migration 046 not applied?`)
    else if (pinAge > FRESH_DAYS) skip('A2: Preferred sale barn pin', `Miles City's newest report is ${pinDate ?? 'missing'} — ${Number.isFinite(pinAge) ? `${pinAge} days old` : 'no data'}, past the ${FRESH_DAYS}-day window, so the pin correctly does not resolve`)
    else {
      await page.goto(`/dashboard?fips=${HOME_FIPS}&view=markets`, { waitUntil: 'domcontentloaded' })
      await page.getByText('Auction reference', { exact: true }).waitFor({ timeout: 30_000 }).catch(() => {})
      const pinned = await text(page)
      record('A2: Preferred sale barn pin → "Preferred sale barn — Miles City"', pin.ok() && /Preferred sale barn — Miles City/.test(pinned), `PATCH ${pin.status()} · ${(pinned.match(/Preferred sale barn — [A-Za-z ]+/) ?? [''])[0]}`)
    }

    // ── Phone widths (Block 2.5 mobile audit): no horizontal scroll, 48 px targets,
    //    15 px text floor inside the Markets cards, a full-width chart, a tappable point,
    //    a tappable event marker — measured, not inferred from CSS. ──
    const MEASURE = `(function(width){
      var cards = Array.from(document.querySelectorAll('[data-audit="history-card"],[data-audit="auction-card"],[data-audit="herd-value-card"],[data-audit="reported-sale"],[data-audit="what-changed"],[data-audit="sell-pin"]'));
      var overflowX = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      var small = []; var tiny = [];
      cards.forEach(function(card){
        Array.from(card.querySelectorAll('button, select, a[href]')).forEach(function(el){ var b = el.getBoundingClientRect(); if (b.height > 0 && b.height < 48) small.push((el.textContent||'').trim().slice(0,24) + ' ' + Math.round(b.height) + 'px') });
        Array.from(card.querySelectorAll('p, span, li, label, text, tspan, option')).forEach(function(el){ var t = (el.textContent||'').trim(); var f = parseFloat(getComputedStyle(el).fontSize); var caps = getComputedStyle(el).textTransform === 'uppercase'; if (t && f > 0 && f < 15 && !caps && el.tagName.toLowerCase() !== 'option') tiny.push(el.tagName.toLowerCase() + ' ' + f + 'px ' + t.slice(0,24)) });
      });
      var svg = (document.querySelector('[data-audit="history-card"]') || document).querySelector('[data-audit="chart"] svg.recharts-surface');
      var chartW = svg ? Math.round(svg.getBoundingClientRect().width) : 0;
      var hc = document.querySelector('[data-audit="history-card"]');
      var cardW = hc ? Math.round(hc.getBoundingClientRect().width) : 0;
      var cs = hc ? getComputedStyle(hc) : null;
      var cardInner = hc ? Math.round(cardW - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)) : 0;
      var pts = document.querySelectorAll('[data-audit="point"]').length;
      return { overflowX: overflowX, small: small.slice(0,8), smallCount: small.length, tiny: tiny.slice(0,8), tinyCount: tiny.length, chartW: chartW, cardW: cardW, cardInner: cardInner, pts: pts };
    })`
    for (const width of [320, 360, 375, 390, 430]) {   // Block 6B: 360 added as its own check
      const mctx = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
      const mp = await signIn(mctx)
      await mp.goto(`/dashboard?fips=${HOME_FIPS}&view=markets`, { waitUntil: 'domcontentloaded' })
      await mp.getByText(/Points are reported sales/).first().waitFor({ timeout: 45_000 }).catch(() => {})
      await mp.waitForTimeout(1200)
      const m = await mp.evaluate(`${MEASURE}(${width})`) as { overflowX: number; small: string[]; smallCount: number; tiny: string[]; tinyCount: number; chartW: number; cardW: number; cardInner: number; pts: number }
      record(`${width}px: no horizontal page scroll`, m.overflowX === 0, `overflow ${m.overflowX}px`)
      record(`${width}px: every Markets control ≥ 48 px`, m.smallCount === 0, m.small.join(' | '))
      // Phase A1 — measured from the painted page: no text under 14 px, no text pair under
      // 4.5:1, and navigation / answers at 7:1 (computed color vs the composited backdrop).
      const ta = await mp.evaluate(`${TEXT_AUDIT}(${JSON.stringify({ minPx: 14, minRatio: 4.5, essentialRatio: 7, root: 'main' })})`) as TextAudit & { tinyCount: number; lowCount: number; lowEssentialCount: number }
      record(`${width}px: no text under 14 px on the Markets view`, ta.tinyCount === 0, ta.tiny.slice(0, 4).map(n => `${n.px}px "${n.text.slice(0, 24)}"`).join(' | '))
      record(`${width}px: every text pair ≥ 4.5:1 on the Markets view`, ta.lowCount === 0, ta.low.slice(0, 4).map(n => `${n.ratio}:1 "${n.text.slice(0, 24)}"`).join(' | '))
      record(`${width}px: navigation and answers ≥ 7:1 on the Markets view`, ta.lowEssentialCount === 0, ta.lowEssential.slice(0, 4).map(n => `${n.ratio}:1 "${n.text.slice(0, 24)}"`).join(' | '))
      // The chart fills its card, and the card fills the page but for the 16 px gutters.
      record(`${width}px: chart takes the width`, m.chartW >= m.cardInner - 2 && m.cardW >= width - 40, `chart ${m.chartW}px in a ${m.cardW}px card (inner ${m.cardInner}) of ${width}`)
      // a point tap opens the detail panel; an event chip opens its source
      const pt = mp.locator('[data-audit="point"]').first()
      if (await pt.count()) {
        await pt.tap().catch(() => pt.click())
        const detail = await mp.locator('[data-audit="point-sheet"]').first().isVisible().catch(() => false)
        record(`${width}px: tapping a point opens its evidence`, detail)
        await mp.waitForTimeout(400)
        const lingering = await mp.locator('.recharts-tooltip-wrapper:visible').count()
        record(`${width}px: no tooltip lingers over the chart after the tap`, lingering === 0, `${lingering} tooltip(s)`)
      }
      else record(`${width}px: tapping a point opens its evidence`, false, 'no points')
      // Block 7: dated events are opt-in from Compare and settings — open it and switch them on before looking for a chip.
      await mp.locator('[data-audit="compare-settings"]').first().click().catch(() => {})
      const evT = mp.locator('[data-audit="events-toggle"]').first()
      if (await evT.count() && (await evT.getAttribute('aria-pressed')) !== 'true') await evT.click().catch(() => {})
      const chip = mp.locator('[data-audit="event-chip"]').first()
      if (await chip.count()) { await chip.tap().catch(() => chip.click()); const src = await mp.getByRole('link', { name: /^Source:/ }).first().isVisible().catch(() => false); record(`${width}px: tapping an event chip shows its source (events switched on from Compare and settings)`, src) }
      else skip(`${width}px: tapping an event chip shows its source`, 'no events (migration 048?)')
      if (width === 390 && process.env.SHOT_DIR) {
        await mp.locator('[data-audit="history-card"]').first().screenshot({ path: `${process.env.SHOT_DIR}/markets-history-390.png` }).catch(() => {})
        await mp.screenshot({ path: `${process.env.SHOT_DIR}/markets-full-390.png`, fullPage: true }).catch(() => {})
      }
      await mctx.close()
    }

    // A4: My Counties (desktop header, signed in) is a 48 px target.
    {
        const dc = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        const dp = await signIn(dc)
        // Block 6A: My Counties lives under Account → Preferences; the header carries the compact Account button.
        const ab = await dp.locator('header [data-audit="account-button"]').first().boundingBox().catch(() => null)
        record('A4: the header Account button is a 48 px target', !!ab && ab.height >= 48, `${ab?.height ?? 0}px`)
        await dp.goto('/account', { waitUntil: 'domcontentloaded' })
        await dp.locator('[data-audit="pref-counties"]').first().waitFor({ timeout: 20_000 }).catch(() => {})
        const mc = await dp.locator('[data-audit="pref-counties"]').first().boundingBox().catch(() => null)
        record('A4: My Counties in the desktop header is a 48 px target', !!mc && mc.height >= 48, `${mc?.height ?? 0}px (under Account → Preferences)`)
        await dc.close()
    }

    // The herd estimate panel — on Markets since Block 6B (1); /ranch/cattle is lot identity only.
    await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
    await page.getByText('Every $1/cwt').first().waitFor({ timeout: 30_000 }).catch(() => {})
    const herd = await text(page)
    record('A4: the Markets lot card carries the sensitivity line', /Every \$1\/cwt move is \$1,650 on this lot/.test(herd))
    // 7C: the scope is stated in the reported-sale block ("… · ~95 mi · Local
    // report · Report ↗"), not as a "Local report — Billings" label on the lot
    // card. Still the barn, still never a county.
    record('A2: the Markets page states its scope as the barn, never a county', /(Local report|Preferred sale barn|Regional reference)/.test(herd) && !/County auction/.test(herd))
    record('2.6I/7C: exactly one report link on the default page', (await page.locator('[data-audit="report-link"]').count()) === 1)
    // ── Block 6B — headline and basis rules, as rendered ──
    {
      // 7C: one lot at a time. The per-lot ROWS are gone — the hero is the
      // selected lot and the select switches it — so the basis rule is checked
      // by selecting the heifer lot and reading the hero, not by finding its row.
      const { data: heiferForBasis } = await admin.from('herd_lots').select('id').eq('created_by', userId).eq('name', 'Replacement heifers').maybeSingle()
      await page.goto(`/markets?fips=${HOME_FIPS}&lot=${heiferForBasis?.id}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="lot-value"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      const heroText = (await page.locator('[data-audit="herd-value-card"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
      const basis = await page.locator('[data-audit="basis-line"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()))
      const heiferPriced = /\$/.test(heroText) && !/Not priced|not priced/i.test(heroText)
      record('6B: the replacement-heifer lot states its basis — a feeder heifer reference, not a breeding value', heiferPriced ? basis.some(b => /Feeder heifer reference — not a breeding value/.test(b)) : /Not priced/i.test(heroText), `basis [${basis.join(' | ')}] · hero "${heroText.slice(0, 90)}"`)
      // No summed total exists in this layout at all. The no-gross SENTENCE
      // appears only when a total would have been dishonest, so it is checked
      // conditionally — printing a reason when the lots would have qualified
      // would itself be the lie.
      const gross = await page.locator('[data-audit="gross-total"]').count()
      const noGross = (await page.locator('[data-audit="no-gross"]').innerText().catch(() => '')).replace(/\s+/g, ' ')
      record('6B/7C: no gross total anywhere, and the no-gross note states a reason when it appears', gross === 0 && (noGross === '' || /^No gross total: .+\.$/.test(noGross)), `gross ${gross} · "${noGross}"`)
      const eyebrow = (await page.locator('[data-audit="your-cattle"] h2').first().innerText().catch(() => '')).trim()
      record('6B/7C: the section reads "Your cattle", never "Herd value"', /^your cattle$/i.test(eyebrow) && !/Herd value/i.test(await text(page)), `"${eyebrow}"`)
      // 7C: receipts are no longer behind "Sale detail" — they are open in the
      // reported-sale block. No click needed, and none is made.
      const receipts = (await page.locator('[data-audit="receipts-scope"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
      record('6B: the receipts header reconciles its scope before the number', /^Receipts: [\d,]+ head (across .+ class(es)?|on the .+ report)/.test(receipts), `"${receipts.slice(0, 100)}"`)

      // ── Block 6 (6I): one selection context — lot, chart, heading, source and receipts agree ──
      const { data: heiferLot } = await admin.from('herd_lots').select('id').eq('created_by', userId).eq('name', 'Replacement heifers').maybeSingle()
      await page.goto(`/markets?fips=${HOME_FIPS}&lot=${heiferLot?.id}`, { waitUntil: 'domcontentloaded' })
      const chartTitleLoc = page.locator('[data-audit="history-card"]').first().locator('[data-audit="chart-title"]')
      await chartTitleLoc.waitFor({ timeout: 30_000 }).catch(() => {})
      const chartTitle = (await chartTitleLoc.innerText().catch(() => '')).trim()
      const selLabel = (await page.locator('[data-audit="lot-selector"] option:checked').innerText().catch(() => '')).trim()
      record('6I: selecting the heifer lot drives the chart too — class Heifers, the lot\'s own weight band', /^Heifers · 6\d\d/.test(chartTitle) && /Replacement heifers/.test(selLabel), `chart "${chartTitle.slice(0, 60)}" · selector "${selLabel}"`)
      const marketLines = await page.locator('[data-audit="changed-market"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()))
      const editLines = await page.locator('[data-audit="changed-edit"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()))
      // Block 46: the edit line reads 'Edited {date}'.
      record('6I: what changed is two labeled lines — the market reference, and the lot\'s own edit — each with its own date', marketLines.length > 0 && marketLines.every(t => /^Market reference: /.test(t)) && editLines.every(t => /^Edited /.test(t)), `${marketLines.length} market lines · ${editLines.length} edit lines · "${(editLines[0] ?? marketLines[0] ?? '').slice(0, 80)}"`)
      // 7C: the thin rule now applies to the HERO — one lot in view, so the
      // "about $Nk" headline and its exact arithmetic are the selected lot's.
      const thinN = await page.locator('[data-audit="thin-about"]').count()
      if (thinN === 0) skip('6I: a thin-sample headline reads "about $Nk" with the exact arithmetic one tap away', 'the selected lot is not priced off a thin sample this week')
      else {
        const about = (await page.locator('[data-audit="thin-about"]').first().innerText().catch(() => '')).trim()
        // "One tap away" is literal: the arithmetic sits inside the closed
        // "How this is figured" details, and a closed details paints nothing,
        // so innerText read an empty string and this went red on a page that
        // was right. Make the tap, then read what is painted.
        const calc = page.locator('[data-audit="lot-calculation"]').first()
        if (await calc.count() && !(await calc.evaluate(e => (e as HTMLDetailsElement).open))) await calc.locator('summary').click()
        const exact = (await page.locator('[data-audit="thin-exact"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
        record('6I: a thin-sample headline reads "about $Nk" with the exact arithmetic one tap away', /^about \$[\d,]+k?$/.test(about) && /\$[\d,]+ = [\d,]+ head ×/.test(exact), `"${about}" · "${exact.slice(0, 90)}"`)
      }
      const phHeading = (await page.locator('#price-history-h').innerText().catch(() => '')).trim()
      const spreadRows = await page.locator('[data-audit="spread-row"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()))
      const deltaRows = await page.locator('[data-audit="delta-row"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()))
      const phLines = [...spreadRows, ...deltaRows]
      // 7C INVERTS THE ASSERTION, not the rule. 6I required every row to name
      // its barn so a pinned barn never headed another barn's values. With the
      // page's barn stated once at the top, repeating it on every row was the
      // repetition this block set out to cut — so a row measured at the PAGE's
      // barn must now be silent about it, and a row measured elsewhere must
      // still say so. The exception is what 6I was protecting; the restatement
      // was not.
      const pageBarnName = (await page.locator('[data-audit="reported-sale-barn"]').first().innerText().catch(() => '')).split('·')[0].trim()
      const namesPageBarn = phLines.filter(t => pageBarnName && t.includes(pageBarnName.replace(/,.*$/, '')))
      record('6I/7C: Price history carries no barn in its heading, and no row restates the page\'s own barn', /^price history$/i.test(phHeading) && phLines.length > 0 && namesPageBarn.length === 0, `heading "${phHeading}" · page barn "${pageBarnName}" · ${phLines.length} lines, ${namesPageBarn.length} restating it · "${(phLines[0] ?? '').slice(0, 70)}"`)
      // 7C: no "Sale detail" disclosure to open — receipts are in the open.
      const rc = (await page.locator('[data-audit="receipts-scope"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ')
      const headline = rc.match(/^Receipts: ([\d,]+) head (across|on the) /)
      const parts = [...rc.matchAll(/: ([\d,]+) head/g)].map(m => parseInt(m[1].replace(/,/g, ''), 10)).slice(1)
      const bound = !!headline && (headline[2] === 'on the' || parts.length === 0 || parts.reduce((a, b) => a + b, 0) === parseInt(headline[1].replace(/,/g, ''), 10))
      record('6I: the receipts headline is bound to what it counts — the sum of the classes it spans, or the one report it came from', bound, rc.slice(0, 140))

      // ── Block 7 (2): one cattle chart on the page by default; the feeder panel beside corn only when opened ──
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="history-card"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      await openChartControls(page)
      // 7C: "Compare with feeder cattle" is gone — a comparison inside a
      // disclosure inside the last section, two taps deep. Corn draws corn
      // alone, which is all it ever did by default, and the assertion is now
      // simply that: one cattle chart on the page, corn in its own units, and
      // no control left offering to overlay them.
      const cattleTitles = () => page.locator('[data-audit="chart-title"]').evaluateAll(els => els.map(e => (e.textContent ?? '').trim()).filter(t => /^(Steers|Heifers) · /.test(t)))
      const cattle7 = await cattleTitles()
      const contextCards = await page.locator('[data-audit="history-card"]').count()
      const overlayControl = await page.locator('[data-audit="corn-compare"]').count()
      record('7-2/7C/40: one cattle chart on the page and no other, no overlay control left', cattle7.length === 1 && contextCards === 1 && overlayControl === 0, `cattle titles ${cattle7.length} · history cards ${contextCards} · overlay controls ${overlayControl}`)

      // ── Block 7 (Part 1): done-when, as rendered — on the DEFAULT page: the disclosures this run opened are
      // remembered per browser (by design), so forget them first and measure what a first visit sees.
      await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('dryline_disclosure_')) localStorage.removeItem(k) })
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="lot-value"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      await page.locator('[data-audit="history-card"]').first().locator('[data-audit="chart"]').waitFor({ timeout: 15_000 }).catch(() => {})
      const yOf = async (sel: string) => { const b = await page.locator(sel).first().boundingBox().catch(() => null); return b ? Math.round(b.y + Number(await page.evaluate('window.scrollY'))) : -1 }
      // 7C: the first number on Markets is the LOT'S VALUE, not the class price.
      // 7-P1 asserted the class price led the page; that was the thing this
      // block set out to change, so the check now names the number that leads.
      const priceText = (await page.locator('[data-audit="lot-value"]').first().innerText().catch(() => '')).trim()
      const priceY = await yOf('[data-audit="lot-value"]'), chartY = await yOf('[data-audit="history-card"] [data-audit="chart"]')
      const saleY = await yOf('[data-audit="reported-sale"]')
      const staleness = (await page.locator('[data-audit="sale-age"]').first().innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
      const dateStrip = await page.locator('[data-audit="markets-report-dates"]').count()
      const videoFeed = await page.locator('[data-audit="video-feed"]').count()
      const title = (await page.locator('[data-audit="markets-title"]').first().innerText().catch(() => '')).trim()
      // visible controls, in document order, with whether each precedes the price (no named inner functions: esbuild's keepNames breaks page.evaluate)
      const controlRows = await page.locator('main [role="radiogroup"], main [role="radio"], main select').evaluateAll(els => els.map(e => ({ y: Math.round(e.getBoundingClientRect().top + window.scrollY), label: e.getAttribute('aria-label') ?? e.tagName.toLowerCase(), group: e.getAttribute('role') === 'radiogroup', visible: e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0 && !e.closest('details:not([open])'), beforePrice: !!document.querySelector('main [data-audit="lot-value"]') && (e.compareDocumentPosition(document.querySelector('main [data-audit="lot-value"]')!) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 })))
      const firstControlBefore = controlRows.some(c => c.visible && c.beforePrice)
      const groupsAboveChart = controlRows.filter(c => c.group && c.visible && chartY > 0 && c.y < chartY).map(c => c.label)
      const cattleEyebrows = (await page.locator('main p').evaluateAll(els => els.filter(e => (e.textContent ?? '').trim() === 'Cattle markets' && e.getBoundingClientRect().height > 0 && !e.closest('details:not([open])')).length))
      const boardState = async (sel: string) => { const n = await page.locator(sel).count(); if (n === 0) return 'absent'; return (await page.locator(sel).first().evaluate(e => e.getBoundingClientRect().height > 0 && !e.closest('details:not([open])'))) ? 'visible' : 'hidden' }
      const firstThings = { priceText, priceY, chartY, firstControlBefore, groupsAboveChart, cattleEyebrows, cull: await boardState('[data-audit="board-cull-cows"]'), bulls: await boardState('[data-audit="board-slaughter-bulls"]'), vertical: /Vertical axis/.test(await text(page)) }
      record('7-P1/7C: the LOT\'S value is the first thing on Markets — above every control and above the chart', /^(\$[\d,]+|about \$[\d,]+k?)$/.test(firstThings.priceText) && firstThings.priceY > 0 && firstThings.chartY > firstThings.priceY && !firstThings.firstControlBefore, `"${firstThings.priceText}" at y=${firstThings.priceY} · chart y=${firstThings.chartY} · a control before it: ${firstThings.firstControlBefore}`)
      record('7C: the reported sale sits directly under the hero, above the chart', saleY > priceY && chartY > saleY, `hero y=${priceY} · reported sale y=${saleY} · chart y=${chartY}`)
      record('7C: one staleness line replaces the three-date strip, and it names the barn and the age', /last reported .+ · (today|yesterday|\d+ days ago)/.test(staleness) && dateStrip === 0, `"${staleness}" · report-date strips ${dateStrip}`)
      record('7C: the title is the page, not a place, and the empty sale-video line is gone', /^Markets$/.test(title) && videoFeed === 0, `title "${title}" · video-feed ${videoFeed}`)
      record('7-P1: no row of controls between the price and the chart beyond the Chart | Sales view switch', firstThings.groupsAboveChart.every(l => l === 'View') && firstThings.groupsAboveChart.length <= 1, `above the chart: ${firstThings.groupsAboveChart.join(', ') || 'none'}`)
      record('7-P1: no "Cattle markets" heading repeats on the default page, and no "Vertical axis" paragraph', firstThings.cattleEyebrows === 0 && !firstThings.vertical, `visible "Cattle markets" eyebrows ${firstThings.cattleEyebrows} · Vertical axis ${firstThings.vertical}`)
    }
    await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
    const cattle = await text(page)
    record('6B: /ranch/cattle is lot identity only — no price, no sensitivity line, the market link instead', !/Every \$1\/cwt/.test(cattle) && !/\$[\d,]{3,}/.test(cattle) && (await page.locator('[data-audit="lot-market-link"]').count()) >= 1, cattle.slice(0, 120))

    // ── Block 40 — Markets follows what I'm selling ──────────────────────────
    // The page prices the bunches the ranch follows and nothing else; the list
    // is a ranch setting in the profile's herd jsonb, read against the live
    // lots, so a stale id never paints a row.
    {
      const followedInDb = async () => { const { data } = await admin.from('operation_profiles').select('herd').eq('user_id', userId).maybeSingle(); const h = (data as { herd?: { followed?: unknown } } | null)?.herd; return Array.isArray(h?.followed) ? (h!.followed as string[]) : [] }
      const waitDb = async (want: (ids: string[]) => boolean) => { for (let i = 0; i < 20; i++) { if (want(await followedInDb())) return true; await page.waitForTimeout(500) } return false }
      const links = await page.locator('[data-audit="lot-market-link"]').evaluateAll(els => els.map(e => `${e.getAttribute('data-followed')}:${(e.textContent ?? '').trim()}`))
      record('40: a followed bunch\'s Cattle row links to Markets', links.length === 2 && links.every(l => l.startsWith('true:Markets')), links.join(' | '))

      // Unfollow the heifers on Markets: the row is the control.
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="followed-line"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      const lineBefore = (await page.locator('[data-audit="followed-line"]').first().innerText().catch(() => '')).trim()
      await page.locator('[data-audit="followed-line"]').first().click().catch(() => {})
      await page.locator(`[data-audit="followed-row"][data-id="${heiferId}"]`).click({ timeout: 10_000 }).catch(() => {})
      const unfollowed = await waitDb(ids => ids.length === 1 && ids[0] === steerId)
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="lot-value"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      const subject = (await page.locator('[data-audit="lot-subject"]').first().innerText().catch(() => '')).trim()
      const selectors = await page.locator('[data-audit="lot-selector"]').count()
      const changedRows = await page.locator('[data-audit="changed-row"]').count()
      const lineAfter = (await page.locator('[data-audit="followed-line"]').first().innerText().catch(() => '')).trim()
      record('40: unfollowing a bunch on Markets takes it off the page — one bunch priced, no selector, one changed row, the line counts it', unfollowed && /Steers/.test(subject) && !/heifer/i.test(subject) && selectors === 0 && changedRows === 1 && /^1 of 2 bunches/.test(lineAfter), `db ${unfollowed} · subject "${subject}" · selectors ${selectors} · changed rows ${changedRows} · line "${lineBefore}" → "${lineAfter}"`)

      // The unfollowed bunch's Cattle row: one tap follows it and lands on Markets.
      await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
      const heiferLink = page.locator(`#lot-${heiferId} [data-audit="lot-market-link"]`).first()
      const heiferLinkText = (await heiferLink.innerText().catch(() => '')).trim()
      await heiferLink.click({ timeout: 10_000 }).catch(() => {})
      const landed = await page.waitForURL(/\/markets\?lot=/, { timeout: 20_000 }).then(() => true).catch(() => false)
      const refollowed = await waitDb(ids => ids.includes(heiferId) && ids.includes(steerId))
      record('40: an unfollowed bunch\'s Cattle row says Follow on Markets — one tap follows it and lands on Markets with it selected', /^Follow on Markets/.test(heiferLinkText) && landed && refollowed && page.url().includes(`lot=${heiferId}`), `"${heiferLinkText}" · landed ${landed} · db ${refollowed} · ${page.url().replace(BASE, '')}`)

      // Nothing followed: the list is the page; nothing is priced.
      await admin.from('operation_profiles').update({ herd: { followed: [] } }).eq('user_id', userId)
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="followed-bunches"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      const noneOpen = await page.locator('[data-audit="followed-bunches"]').first().getAttribute('data-open').catch(() => null)
      const noneRows = await page.locator('[data-audit="followed-row"]').count()
      const nonePriced = await page.locator('[data-audit="lot-value"], [data-audit="reported-sale"], [data-audit="history-card"], [data-audit="what-changed"], [data-audit="price-protection"]').count()
      const noneBarn = await page.locator('[data-audit="sell-barn-picker"], [data-audit="sell-barn"]').count()
      record('40: with nothing followed the list of bunches stands open where the price would be, nothing is priced, the barn setting stays', noneOpen === 'true' && noneRows === 2 && nonePriced === 0, `open ${noneOpen} · rows ${noneRows} · priced surfaces ${nonePriced} · barn setting ${noneBarn}`)

      // A stale id (a deleted or split bunch) never paints a row and never breaks the page.
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, randomUUID()] } }).eq('user_id', userId)
      await page.goto(`/markets?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
      await page.locator('[data-audit="lot-value"]').first().waitFor({ timeout: 45_000 }).catch(() => {})
      const staleValue = (await page.locator('[data-audit="lot-value"]').first().innerText().catch(() => '')).trim()
      const staleChanged = await page.locator('[data-audit="changed-row"]').count()
      const staleLine = (await page.locator('[data-audit="followed-line"]').first().innerText().catch(() => '')).trim()
      const staleEmpty = await page.locator('[data-audit="changed-row"]:empty, [data-audit="followed-row"]:empty').count()
      record('40: a stale id in the followed list paints nothing — the live bunch is priced, no empty row, the line counts one', /\$/.test(staleValue) && staleChanged === 1 && /^1 of 2 bunches/.test(staleLine) && staleEmpty === 0, `value "${staleValue}" · changed rows ${staleChanged} · line "${staleLine}" · empty rows ${staleEmpty}`)
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId] } }).eq('user_id', userId)
    }

    // ── Block 2.6A — out-of-state counties: never "Nearby", never contradicting ──
    // Signed OUT (the public county view the audit walked). A county with no supported
    // auction inside the discovery radius says so, and any barn it still names is a
    // "Regional reference — Town, ST · ~N mi". The no-coverage sentence and a Nearby
    // label never share a page.
    const pub = await browser.newContext({ baseURL: BASE, viewport: { width: 420, height: 900 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
    try {
      for (const [fips, name] of [['48375', 'Potter TX'], ['31041', 'Custer NE'], ['19153', 'Polk IA'], ['41039', 'Lane OR']] as const) {
        const pp = await pub.newPage()
        await pp.goto(`/dashboard?fips=${fips}&view=markets`, { waitUntil: 'domcontentloaded' })
        await pp.getByText('Auction reference', { exact: true }).waitFor({ timeout: 30_000 }).catch(() => {})
        await pp.getByText(/Points are reported sales|No nearby barn|Regional reference/).first().waitFor({ timeout: 45_000 }).catch(() => {})
        const b = await text(pp)
        const nearby = /Local report —|Nearby auction reference|Nearby —/.test(b)
        const noLocal = /No reporting auction within \d+ approx\. straight-line miles/.test(b)
        const ref = /Regional reference — [A-Za-z .'-]+, [A-Z]{2} · ~[\d,]+ mi/.test(b)
        record(`2.6A ${name}: no "Nearby" label`, !nearby)
        record(`2.6A ${name}: no-coverage sentence and a Nearby label never co-occur`, !(noLocal && nearby))
        record(`2.6A ${name}: says no auction within the radius, and any reference is labeled regional with state + ~miles`, noLocal && (ref || !/Report ↗/.test(b)), ref ? (b.match(/Regional reference — [^·]+· ~[\d,]+ mi/) ?? [])[0] : 'no reference offered')
        await pp.close()
      }
      // ── Phase A4 — one surface system, measured on the public Today at 390 px: three radii
      //    (8 / 12 / pill), no shadow on anything in main, every link/button ≥ 48 px, the LFP
      //    disclosure a 52 px full row that says what it opens with visible Show/Hide. ──
      {
        const sc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        const sp = await sc.newPage()
        await sp.goto(`/dashboard?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
        await sp.getByText(/Payment estimate and steps|LFP status/).first().waitFor({ timeout: 30_000 }).catch(() => {})
        await sp.waitForLoadState('networkidle', { timeout: 20_000 }).catch(() => {})
        const a4 = await sp.evaluate(`(function(){
          var els = Array.from(document.querySelectorAll('main *'));
          var radii = {}; var shadows = []; var small = [];
          els.forEach(function(el){ var cs = getComputedStyle(el); var b = el.getBoundingClientRect(); if (b.width === 0 || b.height === 0) return;
            var r = cs.borderTopLeftRadius; if (r && r !== '0px') { var px = parseFloat(r); var key = px >= b.height / 2 ? 'pill' : r; radii[key] = (radii[key] || 0) + 1; }
            if (cs.boxShadow && cs.boxShadow !== 'none' && !el.closest('[role="dialog"], .fixed, [data-audit="selection-strip"]')) shadows.push(el.tagName + '.' + String(el.className).slice(0, 30));
            if ((el.tagName === 'A' && el.getAttribute('href')) || el.tagName === 'BUTTON') { if (b.height < 48 && !el.closest('svg')) small.push((el.textContent || '').trim().slice(0, 24) + ' ' + Math.round(b.height) + 'px'); }
          });
          var lfp = Array.from(document.querySelectorAll('main button')).find(function(b){ return /Payment estimate and steps/.test(b.textContent || ''); });
          return { radii: radii, shadows: shadows.slice(0, 6), small: small.slice(0, 8), smallCount: small.length, lfp: lfp ? { h: Math.round(lfp.getBoundingClientRect().height), w: Math.round(lfp.getBoundingClientRect().width), text: (lfp.textContent || '').split(/[\\t\\n\\r ]+/).join(' ').trim(), expanded: lfp.getAttribute('aria-expanded') } : null };
        })()`) as { radii: Record<string, number>; shadows: string[]; small: string[]; smallCount: number; lfp: { h: number; w: number; text: string; expanded: string | null } | null }
        const radiiKeys = Object.keys(a4.radii)
        record('A4: three radii on the Today page — 8 px, 12 px, pill', radiiKeys.every(k => k === '8px' || k === '12px' || k === 'pill'), JSON.stringify(a4.radii))
        record('A4: no shadow on ordinary surfaces in main', a4.shadows.length === 0, a4.shadows.join(' | '))
        record('A4: every link and button on Today is at least 48 px tall', a4.smallCount === 0, a4.small.join(' | '))
        record('A4: the LFP disclosure is a 52 px full row that says what it opens, with a chevron (Block 46: no Show/Hide words)', !!a4.lfp && a4.lfp.h >= 52 && a4.lfp.w >= 300 && /Payment estimate and steps/.test(a4.lfp.text) && !/Show|Hide/.test(a4.lfp.text) && a4.lfp.expanded != null, a4.lfp ? `${a4.lfp.h}×${a4.lfp.w} "${a4.lfp.text}" aria-expanded=${a4.lfp.expanded}` : 'no disclosure')
        const signin = await sp.locator('header a[href="/signin"]').first().boundingBox().catch(() => null)
        record('A4: the header Sign in is a 48 px target', !!signin && signin.height >= 48, `${signin?.height ?? 0}px`)
        await sc.close()
      }
      // (Block 51: that landing lives at /pilot now; / is the morning page.)
      // ── Phase A3 — the homepage has something to tap: at 390×844 and 1440×900 at least one
      //    interactive element sits fully inside the first viewport, and the example image is
      //    captioned above and placed after the actions. ──
      for (const [w, h] of [[390, 844], [1440, 900]] as const) {
        const lc = await browser.newContext({ baseURL: BASE, viewport: { width: w, height: h }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        const lp = await lc.newPage()
        await lp.goto('/pilot', { waitUntil: 'domcontentloaded' })
        await lp.getByText('Try it').first().waitFor({ timeout: 30_000 }).catch(() => {})
        const fold = await lp.evaluate(`(function(h){
          var els = Array.from(document.querySelectorAll('main a[href], main button')).map(function(el){ var b = el.getBoundingClientRect(); return { text: (el.textContent||'').trim().slice(0,30), top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; });
          var inFold = els.filter(function(e){ return e.height > 0 && e.top >= 0 && e.bottom <= h; });
          var img = document.querySelector('main img'); var cap = Array.from(document.querySelectorAll('main p')).find(function(p){ return /Example ranch record/i.test(p.textContent||''); });
          var actions = document.querySelector('[data-audit="landing-actions"]');
          return { inFold: inFold, imgTop: img ? Math.round(img.getBoundingClientRect().top + window.scrollY) : null, capTop: cap ? Math.round(cap.getBoundingClientRect().top + window.scrollY) : null, actionsBottom: actions ? Math.round(actions.getBoundingClientRect().bottom + window.scrollY) : null };
        })(${h})`) as { inFold: { text: string; height: number }[]; imgTop: number | null; capTop: number | null; actionsBottom: number | null }
        record(`A3 ${w}×${h}: a real action sits fully inside the first viewport`, fold.inFold.some(e => /^Try it$/.test(e.text) && e.height >= 48), fold.inFold.map(e => `${e.text} ${e.height}px`).join(' | ') || 'nothing interactive above the fold')
        if (w === 390) record('A3: the example image is captioned above and comes after the actions', fold.imgTop != null && fold.capTop != null && fold.actionsBottom != null && fold.capTop < fold.imgTop && fold.actionsBottom <= fold.capTop, `actions end ${fold.actionsBottom} · caption ${fold.capTop} · image ${fold.imgTop}`)
        await lc.close()
      }
      // ── Phase A2 — one column: the county control, the heading, the tabs, and the first
      //    section share one left edge at a phone width and on a desktop; no FIPS in the heading. ──
      for (const width of [390, 1440]) {
        const pc = await browser.newContext({ baseURL: BASE, viewport: { width, height: 900 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        const pp = await pc.newPage()
        await pp.goto(`/dashboard?fips=${HOME_FIPS}`, { waitUntil: 'domcontentloaded' })
        await pp.locator('[role="tablist"]').first().waitFor({ timeout: 30_000 }).catch(() => {})
        const edges = await pp.evaluate(`(function(){
          var x = function(sel){ var el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().left) : null; };
          var h1 = document.querySelector('main h1');
          return { control: x('[data-audit="county-control"]'), h1: h1 ? Math.round(h1.getBoundingClientRect().left) : null, tabs: x('[role="tablist"]'), section: x('main section, main [data-audit$="-card"]'), h1Text: h1 ? h1.textContent : '', chooserOpen: !!document.querySelector('#county-search') };
        })()`) as { control: number | null; h1: number | null; tabs: number | null; section: number | null; h1Text: string; chooserOpen: boolean }
        const xs = [edges.control, edges.h1, edges.tabs, edges.section].filter((v): v is number => v != null)
        record(`A2 ${width}px: county control, heading, tabs, and first section share one left edge`, xs.length >= 3 && Math.max(...xs) - Math.min(...xs) <= 2, JSON.stringify(edges))
        if (width === 390) {
          record('A2: no FIPS in the heading', !/FIPS/.test(edges.h1Text), edges.h1Text.trim())
          record('A2: the county rests as a statement with Change, not a search field', !edges.chooserOpen && /Change/.test((await pp.locator('[data-audit="county-control"]').innerText().catch(() => ''))))
          await pp.locator('[data-audit="county-control"] button').first().click()
          const chooser = await pp.locator('#county-search').count()
          const cancelBox = await pp.locator('[data-audit="county-cancel"]').boundingBox().catch(() => null)
          await pp.locator('[data-audit="county-cancel"]').click().catch(() => {})
          const back = await pp.locator('[data-audit="county-control"]').innerText().catch(() => '')
          record('A2: Change opens the chooser with a 48 px Cancel that keeps the county', chooser === 1 && !!cancelBox && cancelBox.height >= 48 && /Petroleum County/.test(back) && /Change/.test(back), `${cancelBox?.height ?? 0}px · after cancel: "${back.replace(/\s+/g, ' ').slice(0, 40)}"`)
        }
        await pc.close()
      }
      // ── Block 2.6D — no displayed "as of" date is in the future (Today view, five counties) ──
      const todayMs = Date.now() + 86_400_000   // a day of slack for the viewer's zone
      for (const [fips, name] of [['48375', 'Potter TX'], ['31041', 'Custer NE'], ['19153', 'Polk IA'], ['41039', 'Lane OR'], [HOME_FIPS, 'Petroleum MT']] as const) {
        const pp = await pub.newPage()
        await pp.goto(`/dashboard?fips=${fips}`, { waitUntil: 'domcontentloaded' })
        await pp.getByText(/U\.S\. Drought Monitor · /).first().waitFor({ timeout: 45_000 }).catch(() => {})
        const b = await text(pp)
        const asOfs = [...b.matchAll(/as of ([A-Z][a-z]{2,8}\.? \d{1,2}, \d{4})/g)].map(m => m[1])
        const future = asOfs.filter(d => Date.parse(d) > todayMs)
        record(`2.6D ${name}: no displayed "as of" date is in the future`, asOfs.length > 0 && future.length === 0, future.length ? `FUTURE: ${future.join(', ')}` : `${asOfs.length} as-of dates, latest ${asOfs.sort((x, y) => Date.parse(x) - Date.parse(y)).slice(-1)[0]}`)
        if (fips === '48375') {
          // Potter County's period runs Nov 1 – Jun 1. Written on Sep 6 this
          // check expected "hasn't started" as a fixed fact, and went red the day
          // the period began. It reads the same window the page is built on and
          // expects the line that is TRUE today: before the start, "hasn't
          // started" and no trigger claim; from the start on, a status and never
          // "hasn't started".
          const gw = resolveDefaultGrazingWindow('48375')
          const begun = new Date().toISOString().slice(0, 10) >= gw.startDate
          const says = /hasn’t started|hasn't started/.test(b)
          const line = (b.match(/(The LFP grazing period[^.]*\.|No D2\+ drought trigger[^.]*\.)/i) ?? [''])[0].slice(0, 120)
          record(begun ? `2.6D Potter TX: its grazing period began ${gw.startDate}, so the card gives a status and does not say it hasn't started` : '2.6D Potter TX: a grazing period that has not begun says so',
            begun ? !says && /LFP status/i.test(b) && line !== '' : says && !/No D2\+ drought trigger/.test(b), `window ${gw.startDate} – ${gw.endDate} · "${line}"`)
        }
        await pp.close()
      }

      // ── Block 54: the county share card, fetched the way a crawler fetches it ──
      // No browser, no cookies: the page's HTML, the og:image URL written in it, and
      // the bytes that URL answers with. Identity first — the HTML must be that
      // county's page (its <title>) before its og:image is believed. The file
      // convention this replaced was never handed the query and threw on every fetch.
      {
        const UA = 'facebookexternalhit/1.1'
        const hdr = (u: string) => ({ 'user-agent': UA, ...(BYPASS && new URL(u).hostname.endsWith('vercel.app') ? { 'x-vercel-protection-bypass': BYPASS } : {}) })
        const card = async (pagePath: string) => {
          const pageUrl = `${BASE}${pagePath}`
          const res = await fetch(pageUrl, { headers: hdr(pageUrl) })
          const html = await res.text()
          const title = (/<title[^>]*>([^<]*)<\/title>/i.exec(html) ?? ['', ''])[1]
          const og = (/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i.exec(html) ?? /<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i.exec(html) ?? ['', ''])[1].replace(/&amp;/g, '&')
          if (!og) return { pageStatus: res.status, title, og, status: 0, type: '', png: false, bytes: Buffer.alloc(0) }
          const imgUrl = new URL(og, pageUrl).toString()
          const img = await fetch(imgUrl, { headers: hdr(imgUrl) })
          const bytes = Buffer.from(await img.arrayBuffer())
          return { pageStatus: res.status, title, og: imgUrl, status: img.status, type: img.headers.get('content-type') ?? '', png: bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', bytes }
        }
        const isImage = (c: { status: number; type: string; png: boolean; bytes: Buffer }) => c.status === 200 && /^image\/png/.test(c.type) && c.png && c.bytes.length > 1000
        const home = await card(`/dashboard?fips=${HOME_FIPS}`)
        const other = await card('/dashboard?fips=48375')
        const plain = await card('/dashboard')
        const homeIs = /Petroleum/.test(home.title), otherIs = /Potter/.test(other.title)
        record('54 share card: a crawler fetching /dashboard?fips=30069 is on Petroleum County\'s page and its og:image names that county',
          home.pageStatus === 200 && homeIs && /[?&]fips=30069\b/.test(home.og), `page ${home.pageStatus} · title "${home.title.slice(0, 60)}" · og:image ${home.og || '(none)'}`)
        record('54 share card: that og:image URL answers 200 with a PNG', homeIs && isImage(home),
          homeIs ? `${home.status} ${home.type} · ${home.bytes.length} bytes · png=${home.png}` : 'could not confirm the county page — image not judged')
        record('54 share card: with no county, the page\'s og:image answers 200 with a PNG (the plain card)', plain.pageStatus === 200 && !!plain.og && !/fips=/.test(plain.og) && isImage(plain),
          `page ${plain.pageStatus} · og:image ${plain.og || '(none)'} · ${plain.status} ${plain.type} · ${plain.bytes.length} bytes`)
        record('54 share card: Petroleum\'s card, Potter\'s card and the plain card are three different images',
          homeIs && otherIs && isImage(home) && isImage(other) && isImage(plain) && !home.bytes.equals(plain.bytes) && !other.bytes.equals(plain.bytes) && !home.bytes.equals(other.bytes),
          homeIs && otherIs ? `bytes ${home.bytes.length} / ${other.bytes.length} / ${plain.bytes.length}` : `could not confirm both county pages (titles "${home.title.slice(0, 40)}" / "${other.title.slice(0, 40)}")`)
        // The route never throws: a county that does not exist gets the plain card, not a 500.
        const bogusUrl = new URL('/dashboard/og?fips=99999', plain.og || BASE).toString()
        const bogus = await fetch(bogusUrl, { headers: hdr(bogusUrl) })
        const bogusBytes = Buffer.from(await bogus.arrayBuffer())
        record('54 share card: a county that does not exist gets the plain card, never an error', isImage(plain) && bogus.status === 200 && bogusBytes.equals(plain.bytes), `${bogus.status} · ${bogusBytes.length} bytes vs plain ${plain.bytes.length}`)
      }
    } finally {
      await pub.close()
    }
  } finally {
    await browser.close()
    await teardown('finish')
  }
  const fails = results.filter(r => !r.pass).length, skips = results.filter(r => r.skip).length
  console.log(`\n${results.length - fails - skips} PASS · ${fails} FAIL${skips ? ` · ${skips} SKIP` : ''}${fails ? '  — BLOCKED' : ''}  —  ${suiteIdentity()}\n`)
  process.exit(fails ? 1 : 0)
}
main().catch(async err => { console.error('\nsmoke crashed:', err instanceof Error ? err.message : err); try { await teardown('after crash') } catch {} ; process.exit(2) })
