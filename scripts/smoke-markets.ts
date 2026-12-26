// ─── Markets smoke (Block 2.5) — the honesty rules, checked on a deployed build ─
//
// Synthetic member (own SMOKE-MARKETS ranch, home county 30069, 300 steers at
// 550 lb and 40 replacement heifers at 600 lb, both followed) opens Markets.
// Since Block 65 the page is a board, and the checks read the board:
//   • ruling 1 — the total is the sum of the rows; each bunch one row with its worth, its
//     move (arrow, sign, dollars) and at most six dots; the barn is one line, as the
//     database has it, and the only way to change the barn; four bunches fit 390 × 700
//   • ruling 2 — tap a bunch: a row per barn with date and miles, highest price first, his
//     own barn marked, the difference exact arithmetic, thin rows without per-head dollars;
//     the two fixture barns (off production); eight dots with the price on the newest
//   • ruling 3 — one closed fold "More": price protection, other classes, receipts labelled
//     as what they are, one link to the USDA report; the old sections gone
//   • never: a county price, a slaughter price as breeding value, a line between sales,
//     a sentence saying which barn to use
//   • phone widths 320–430: no sideways scroll, 48 px targets, 14 px text, contrast
//   • Block 40: following and unfollowing; nothing followed; a stale id; no bunches at all
//   • Block 2.6C: the LRP hero follows the picked term (inside More)
//   • Block 2.6A: Potter TX, Custer NE, Polk IA, Lane OR (signed out) never show a
//     "Nearby" label; the no-coverage sentence and a Nearby label never co-occur
//   • Phase A1–A4, Block 2.6D, Block 54 share card — the public pages, unchanged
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
import { deleteRanches, madeRanch, planRanches, printLeft, ranchTail } from './lib/ranch-sweep'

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
  const plan = await planRanches(admin, PREFIX, ids)   // read while the memberships still stand
  let n = 0
  if (ids.length) {
    for (const t of ['events', 'places', 'operation_profiles']) n += (await admin.from(t).delete().in('user_id', ids).select('user_id')).data?.length ?? 0
    n += (await admin.from('herd_lots').delete().in('created_by', ids).select('id')).data?.length ?? 0
    n += (await admin.from('profiles').delete().in('id', ids).select('id')).data?.length ?? 0
  }
  n += (await deleteRanches(admin, plan, label)).gone
  if (ids.length) n += (await admin.from('ranch_members').delete().in('user_id', ids).select('user_id')).data?.length ?? 0
  for (const id of ids) { await admin.auth.admin.deleteUser(id); n++ }
  console.log(`teardown (${label}): removed ${n}`)
  printLeft(label)
}

async function seed() {
  const { data: created, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true })
  if (error || !created.user) throw new Error(`createUser: ${error?.message}`)
  userId = created.user.id
  const { data: ranch } = await admin.from('ranches').insert({ name: `${PREFIX} ranch` }).select('id').single()
  madeRanch(ranch!.id as string)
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
  const HEADERS: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const ON_PRODUCTION = !BASE.includes('vercel.app') && !BASE.includes('localhost')
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 420, height: 900 }, extraHTTPHeaders: HEADERS })
  try {
    const page = await signIn(ctx)
    // ── Block 65 — Markets: what mine are worth, and where to sell them ───────
    // Identity first on every read: the header names this suite's ranch, the page
    // is Markets, and the board says which barn it is reading (data-barn).
    const READ_BOARD = `(function(){
      var q = function(s, r){ return Array.from((r || document).querySelectorAll(s)) };
      var t = function(e){ return e ? (e.innerText || '').replace(/\\s+/g, ' ').trim() : '' };
      var box = function(e){ var b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) } };
      var board = document.querySelector('[data-audit="markets-board"]');
      var more = document.querySelector('[data-audit="markets-more"]');
      var main = document.querySelector('main');
      var outside = main ? main.cloneNode(true) : null;
      if (outside) q('[data-audit="markets-more"]', outside).forEach(function(n){ n.remove() });
      var tab = q('nav').filter(function(n){ return getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0 })[0];
      var total = document.querySelector('[data-audit="markets-total"]');
      return {
        ranch: t(document.querySelector('[data-audit="header-ranch"]')),
        title: t(document.querySelector('[data-audit="markets-title"]')),
        barn: board ? board.getAttribute('data-barn') : null,
        total: total ? { text: t(total), value: Number(total.getAttribute('data-value') || 'NaN'), box: box(total) } : null,
        totalMove: t(document.querySelector('[data-audit="markets-total-move"]')),
        pricedCount: t(document.querySelector('[data-audit="markets-priced-count"]')),
        rows: q('[data-audit="bunch-rows"] [data-audit="bunch-row"]').map(function(r){
          var w = r.querySelector('[data-audit="bunch-worth"]'), m = r.querySelector('[data-audit="bunch-move"]'), svg = r.querySelector('[data-audit="sale-dots"]');
          return { id: r.getAttribute('data-id'), name: t(r.querySelector('[data-audit="bunch-name"]')), detail: t(r.querySelector('[data-audit="bunch-detail"]')),
            worth: t(w), value: Number((w && w.getAttribute('data-value')) || 'NaN'), move: t(m), thin: !!r.querySelector('[data-audit="bunch-thin"]'),
            dots: svg ? svg.querySelectorAll('circle').length : 0, joins: svg ? svg.querySelectorAll('path,line,polyline,polygon').length : 0, box: box(r) } }),
        moreRows: q('[data-audit="bunch-rows-more"] [data-audit="bunch-row"]').length,
        classRows: q('[data-audit="class-row"]').map(function(r){ var svg = r.querySelector('svg'); return { cls: r.getAttribute('data-class'), text: t(r), dots: svg ? svg.querySelectorAll('circle').length : 0 } }),
        barnLine: (function(){ var b = document.querySelector('[data-audit="barn-line"]'); return b ? { text: t(b.querySelector('[data-audit="barn-line-text"]')), tag: b.tagName, can: b.getAttribute('data-can-change'), old: (b.querySelector('[data-audit="barn-age"]') || b).getAttribute('data-old'), box: box(b) } : null })(),
        noLocal: t(document.querySelector('[data-audit="barn-no-local"]')),
        all: (function(){ var a = document.querySelector('[data-audit="followed-bunches"]'); return a ? { open: a.getAttribute('data-open'), line: t(a.querySelector('[data-audit="followed-line"]')), toggles: q('[data-audit="followed-row"]', a).length } : null })(),
        gone: q('[data-audit="history-card"],[data-audit="history-card-hold"],[data-audit="price-history-section"],[data-audit="what-changed"],[data-audit="reported-sale"],[data-audit="sell-pin"],[data-audit="lot-selector"],[data-audit="chart"],svg.recharts-surface,#sell-barn').length,
        locked: q('[data-audit="locked-markets-bunches"]').length,
        addBunch: t(document.querySelector('[data-audit="markets-add-bunch"]')),
        more: more ? { open: more.getAttribute('data-open'), summary: t(more.querySelector('summary')), nested: q('details', more).length, top: box(more).top } : null,
        receiptsOutside: outside ? /receipts/i.test(outside.innerText || outside.textContent || '') : null,
        receiptEls: q('[data-audit="receipts-line"],[data-audit="receipts-total"]').map(function(e){ return { inMore: !!e.closest('[data-audit="markets-more"]'), text: (e.textContent || '').replace(/\\s+/g, ' ').trim() } }),
        joins: q('svg[data-dots]').reduce(function(n, s){ return n + s.querySelectorAll('path,line,polyline,polygon').length }, 0) + q('svg.recharts-surface').length,
        outsideText: outside ? (outside.innerText || '').replace(/\\s+/g, ' ') : '',
        tabTop: tab ? Math.round(tab.getBoundingClientRect().top) : window.innerHeight,
        viewport: window.innerHeight,
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    })()`
    type Box = { top: number; bottom: number; h: number }
    type Board = {
      ranch: string; title: string; barn: string | null
      total: { text: string; value: number; box: Box } | null; totalMove: string; pricedCount: string
      rows: { id: string; name: string; detail: string; worth: string; value: number; move: string; thin: boolean; dots: number; joins: number; box: Box }[]
      moreRows: number; classRows: { cls: string; text: string; dots: number }[]
      barnLine: { text: string; tag: string; can: string | null; old: string | null; box: Box } | null; noLocal: string
      all: { open: string | null; line: string; toggles: number } | null
      gone: number; locked: number; addBunch: string
      more: { open: string | null; summary: string; nested: number; top: number } | null
      receiptsOutside: boolean | null; receiptEls: { inMore: boolean; text: string }[]; joins: number; outsideText: string
      tabTop: number; viewport: number; overflowX: number
    }
    const openMarkets = async (p: Page, path = `/markets?fips=${HOME_FIPS}`): Promise<Board> => {
      await p.goto(path, { waitUntil: 'domcontentloaded' })
      await p.locator('[data-audit="markets-board"]').first().waitFor({ timeout: 60_000 }).catch(() => {})
      await p.locator('[data-audit="markets-more"]').first().waitFor({ timeout: 30_000 }).catch(() => {})
      await p.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      return await p.evaluate(READ_BOARD) as Board
    }
    const mine = (b: Board) => new RegExp(PREFIX, 'i').test(b.ranch) && b.title === 'Markets'
    const cant = (b: Board) => `could not confirm this suite's ranch on Markets (header "${b.ranch}", title "${b.title}") — nothing read`
    const MOVE = /^(▲ \+\$[\d,]+|▼ −\$[\d,]+|\$0)$/
    const TELLS = /\b(best (barn|price|place|bet)|recommend|we suggest|you should|should (sell|send|haul)|send (them|your)|sell (them )?(at|to) |haul (them )?to|top pick|go with)\b/i
    // What the database holds, so the barn line is checked against its subject.
    const { data: snapRows } = await admin.from('mars_price_snapshots').select('slug_id, barn_name, report_date')
    const snaps = (snapRows ?? []) as { slug_id: string; barn_name: string; report_date: string }[]
    const daysOld = (iso: string) => Math.floor((Date.now() - Date.parse(`${iso}T00:00:00Z`)) / 86_400_000)   // lib/barn-geo ageDays, to the letter
    const shortDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

    // ── Ruling 1 — the first screen reads like a stock app ───────────────────
    const b1 = await openMarkets(page)
    const body = b1.outsideText
    if (!mine(b1)) {
      for (const n of ['65 (ruling 1): the total is the sum of the bunch rows', '65 (ruling 1): every followed bunch is one row', '65 (ruling 1): a move is an arrow and a sign', '65 (ruling 1): the barn is one line under the rows', '65 (ruling 3): the old sections are gone', '65 (ruling 3): More is one closed fold']) record(n, false, cant(b1))
    } else {
      const sum = b1.rows.reduce((n, r) => n + (Number.isFinite(r.value) ? r.value : 0), 0)
      const pricedN = b1.rows.filter(r => Number.isFinite(r.value)).length
      record('65 (ruling 1): the total is the sum of the bunch rows, in dollars, and says "N of M bunches priced" only when one has no price',
        !!b1.total && pricedN > 0 && b1.total.value === sum && /^(about )?\$[\d,]+$/.test(b1.total.text) && (pricedN < b1.rows.length ? b1.pricedCount === `${pricedN} of ${b1.rows.length} bunches priced` : b1.pricedCount === ''),
        `total "${b1.total?.text}" (${b1.total?.value}) · rows sum ${sum} · ${pricedN} of ${b1.rows.length} priced · line "${b1.pricedCount}"`)
      record('65 (ruling 1): every followed bunch is one row — name, head and weight, what it is worth, and a strip of at most six dots with nothing joining them',
        b1.rows.length === 2 && b1.rows.every(r => r.name.length > 0 && /[\d,]+ head · [\d,]+ lb/.test(r.detail) && /^(\$[\d,]+|about \$[\d,]+k?|No price)$/.test(r.worth) && r.joins === 0 && (!Number.isFinite(r.value) || (r.dots >= 1 && r.dots <= 6))),
        b1.rows.map(r => `${r.name} · ${r.detail} · ${r.worth} · ${r.dots} dots`).join(' | '))
      const moves = [b1.totalMove.replace(/ since .*$/, ''), ...b1.rows.map(r => r.move)].filter(Boolean)
      record('65 (ruling 1): a move is an arrow, a sign and dollars — never the color alone — and the total says since when',
        moves.every(m => MOVE.test(m)) && (b1.totalMove === '' || / since ([A-Z][a-z]{2} \d{1,2}|the sale before)$/.test(b1.totalMove)),
        `total "${b1.totalMove || 'no move'}" · rows ${b1.rows.map(r => `"${r.move || (r.thin ? 'thin' : 'no move')}"`).join(' ')}`)
      const snap = snaps.find(s => s.slug_id === b1.barn)
      const wantAge = snap ? (daysOld(snap.report_date) <= 0 ? 'today' : daysOld(snap.report_date) === 1 ? 'yesterday' : `${daysOld(snap.report_date)} days ago`) : ''
      const wantLine = snap ? `${snap.barn_name} · ${shortDay(snap.report_date)} · ${wantAge}${daysOld(snap.report_date) > 8 ? ' · an old report' : ''}` : ''
      record('65 (ruling 1): the barn is one line under the rows — barn · sale date · how old, as the database has it; past eight days it says so in words',
        !!snap && !!b1.barnLine && b1.barnLine.text === wantLine && b1.barnLine.box.top >= Math.max(...b1.rows.map(r => r.box.bottom)) - 1 && b1.barnLine.old === String(daysOld(snap.report_date) > 8),
        snap ? `painted "${b1.barnLine?.text}" · the database says "${wantLine}"` : `the board names barn "${b1.barn}", which the database does not hold`)
      record('A2: a barn quote is never called a county price', !/Petroleum (County )?(auction|price)|County (auction|price)/i.test(body) && !/\bNearby\b/.test(body), (body.match(/.{0,30}County (auction|price).{0,20}/i) ?? ['absent'])[0])
      record('65 (ruling 3): the price-history card and its hold, "Changes since you checked", the reported-sale block, the standing barn picker and the bunch select are gone; no locked teaser for a signed-in person',
        b1.gone === 0 && b1.locked === 0 && !/changes since you checked/i.test(body) && !/price history/i.test(body), `${b1.gone} old surface(s) · ${b1.locked} teaser(s)`)
      record('65 (ruling 3): More is one closed fold at the bottom, with no fold inside it, and receipts appear nowhere outside it',
        !!b1.more && b1.more.open === 'false' && /^More\b/.test(b1.more.summary) && b1.more.nested === 0 && b1.more.top >= (b1.barnLine?.box.bottom ?? 0) && b1.receiptsOutside === false && b1.receiptEls.every(e => e.inMore),
        `open ${b1.more?.open} · "${b1.more?.summary.slice(0, 60)}" · folds inside ${b1.more?.nested} · receipts outside ${b1.receiptsOutside} · ${b1.receiptEls.length} receipt line(s), all inside: ${b1.receiptEls.every(e => e.inMore)}`)
      record('65: no sentence on Markets says which barn to use', !TELLS.test(body), (body.match(TELLS) ?? ['none'])[0])
      record('B5: no correlation number anywhere', !/R²|R\^2|correlation|explains \d+%/i.test(body))
      record('7.2: no dollar gain is stated without the sale it is measured from', b1.totalMove === '' || / since /.test(b1.totalMove), b1.totalMove || 'no move')
    }

    // ── Ruling 3 — the fold, opened ───────────────────────────────────────────
    await page.locator('[data-audit="markets-more-summary"]').first().click().catch(() => {})
    await page.locator('[data-audit="markets-more"][data-open="true"]').first().waitFor({ timeout: 10_000 }).catch(() => {})
    {
      const m = await page.evaluate(`(function(){
        var more = document.querySelector('[data-audit="markets-more"]'); if (!more) return null;
        var q = function(s){ return Array.from(more.querySelectorAll(s)) };
        var t = function(e){ return (e.textContent || '').replace(/\\s+/g, ' ').trim() };
        return { open: more.getAttribute('data-open'), protection: q('[data-audit="price-protection"]').length, row: q('[data-audit="price-protection-row"]').map(t)[0] || '',
          boards: q('[data-audit^="board-"]').map(function(e){ return e.getAttribute('data-audit') + ': ' + t(e.querySelector('p')) }),
          lines: q('[data-audit="receipts-line"]').map(t), total: q('[data-audit="receipts-total"]').map(t)[0] || '',
          links: q('[data-audit="report-link"]').map(function(a){ return { href: a.getAttribute('href'), text: t(a), h: Math.round(a.getBoundingClientRect().height) } }),
          pageLinks: document.querySelectorAll('[data-audit="report-link"]').length };
      })()`) as { open: string | null; protection: number; row: string; boards: string[]; lines: string[]; total: string; links: { href: string | null; text: string; h: number }[]; pageLinks: number } | null
      if (!mine(b1) || !m || m.open !== 'true') record('65 (ruling 3): More holds price protection, the other classes, the receipts and the USDA report', false, m ? `the fold did not open (data-open ${m.open}) — nothing read` : cant(b1))
      else {
        record('65 (ruling 3): More holds price protection, the other classes, and one link to the full USDA report',
          m.protection === 1 && /^LRP references · /.test(m.row) && m.boards.length >= 1 && m.links.length === 1 && m.pageLinks === 1 && /^https:\/\/mymarketnews\.ams\.usda\.gov\/viewReport\/\d+$/.test(m.links[0].href ?? '') && /^Full USDA report/.test(m.links[0].text) && m.links[0].h >= 48,
          `protection "${m.row.slice(0, 60)}" · ${m.boards.length} boards · link "${m.links[0]?.text}" → ${m.links[0]?.href} (${m.links[0]?.h}px)`)
        const nums = m.lines.map(l => Number((/receipts: ([\d,]+) head$/.exec(l)?.[1] ?? 'x').replace(/,/g, '')))
        record('65 (ruling 3): every receipts figure is labelled as what it is — "<class> receipts: N head" — and the total is their sum',
          m.lines.length > 0 && m.lines.every(l => /^(Feeder|Slaughter|Replacement) Cattle receipts: [\d,]+ head$/.test(l)) && (m.lines.length === 1 ? m.total === '' : m.total === `Total receipts: ${nums.reduce((a, c) => a + c, 0).toLocaleString('en-US')} head`),
          `${m.lines.join(' | ')}${m.total ? ` | ${m.total}` : ''}`)
        const bulls = m.boards.filter(x => /slaughter-bulls|cull-cows/.test(x))
        record('A5: a slaughter price is never shown as breeding value — the cull boards say so in their headings', bulls.every(x => /slaughter prices, not breeding value/i.test(x)), bulls.join(' | ') || 'no cull board this week')
      }
      const hrefs = (m?.links ?? []).map(l => l.href ?? '')
      const probe = hrefs[0] ? await page.request.get(hrefs[0], { timeout: 20_000 }).catch(() => null) : null
      if (probe && probe.status() === 200) record('2.6I: the report page answers 200', true, hrefs[0])
      else skip('2.6I: the report page answers 200', `USDA answered ${probe ? probe.status() : 'no response'} — their platform, not ours`)
    }

    // ── Block 2.6C — the LRP hero follows the picked term; chips are unambiguous (inside More) ──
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

    // ── Ruling 2 — tap a bunch: where would they bring the most ───────────────
    const READ_BUNCH = `(function(){
      var q = function(s, r){ return Array.from((r || document).querySelectorAll(s)) };
      var t = function(e){ return e ? (e.innerText || '').replace(/\\s+/g, ' ').trim() : '' };
      var view = document.querySelector('[data-audit="bunch-view"]'); if (!view) return null;
      var cmp = view.querySelector('[data-audit="barn-compare"]');
      var dots = view.querySelector('[data-audit="bunch-sale-dots"]');
      return {
        ranch: t(document.querySelector('[data-audit="header-ranch"]')), id: view.getAttribute('data-id'),
        title: t(view.querySelector('[data-audit="bunch-title"]')), detail: t(view.querySelector('[data-audit="bunch-view-detail"]')),
        worth: t(view.querySelector('[data-audit="bunch-view-worth"]')), value: Number((view.querySelector('[data-audit="bunch-view-worth"]') || view).getAttribute('data-value') || 'NaN'),
        basis: t(view.querySelector('[data-audit="basis-line"]')), fixture: cmp ? cmp.getAttribute('data-fixture') : null,
        rows: q('[data-audit="barn-row"]', view).map(function(r){ var price = r.querySelector('[data-audit="barn-price"]');
          return { slug: r.getAttribute('data-slug'), own: r.getAttribute('data-own') === 'true', recent: r.getAttribute('data-recent') === 'true', name: t(r.querySelector('[data-audit="barn-name"]')),
            ownMarks: r.querySelectorAll('[data-audit="barn-own"]').length, price: price ? t(price) : null, noSale: t(r.querySelector('[data-audit="barn-no-sale"]')),
            miles: t(r.querySelector('[data-audit="barn-miles"]')), date: t(r.querySelector('[data-audit="barn-date"]')), head: t(r.querySelector('[data-audit="barn-head"]')),
            thin: !!r.querySelector('[data-audit="barn-thin"]'), diff: t(r.querySelector('[data-audit="barn-diff"]')), perHead: t(r.querySelector('[data-audit="barn-per-head"]')), text: t(r) } }),
        dots: dots ? dots.querySelectorAll('circle').length : 0, dotJoins: q('svg[data-dots]', view).reduce(function(n, s){ return n + s.querySelectorAll('path,line,polyline,polygon').length }, 0) + q('svg.recharts-surface', view).length,
        newest: t(view.querySelector('[data-audit="bunch-sales-newest"]')), charts: q('svg.recharts-surface, [data-audit="chart"], select, input[type="range"]', view).length,
        text: t(view), back: (view.querySelector('[data-audit="markets-back"]') || view).getAttribute('href'),
        small: q('a[href], button', view).map(function(e){ return { t: t(e).slice(0, 24), h: Math.round(e.getBoundingClientRect().height) } }).filter(function(x){ return x.h > 0 && x.h < 48 }),
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    })()`
    type BarnRead = { slug: string; own: boolean; recent: boolean; name: string; ownMarks: number; price: string | null; noSale: string; miles: string; date: string; head: string; thin: boolean; diff: string; perHead: string; text: string }
    type Bunch = { ranch: string; id: string; title: string; detail: string; worth: string; value: number; basis: string; fixture: string | null; rows: BarnRead[]; dots: number; dotJoins: number; newest: string; charts: number; text: string; back: string | null; small: { t: string; h: number }[]; overflowX: number }
    const readBunch = async (p: Page): Promise<Bunch | null> => {
      await p.locator('[data-audit="bunch-view"]').first().waitFor({ timeout: 60_000 }).catch(() => {})
      await p.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
      return await p.evaluate(READ_BUNCH) as Bunch | null
    }
    const cents = (s: string | null) => Number((/\$([\d,]+\.\d{2})/.exec(s ?? '')?.[1] ?? 'x').replace(/,/g, ''))
    const dollars = (s: string) => { const m = /([+−])\$([\d,]+)/.exec(s); return m ? (m[1] === '−' ? -1 : 1) * Number(m[2].replace(/,/g, '')) : s.startsWith('$0') ? 0 : NaN }
    await openMarkets(page)
    await page.locator(`[data-audit="bunch-row"][data-id="${steerId}"]`).first().click({ timeout: 15_000 }).catch(() => {})
    await page.waitForURL(u => u.searchParams.get('lot') === steerId, { timeout: 20_000 }).catch(() => {})
    const bu = await readBunch(page)
    const buMine = !!bu && new RegExp(PREFIX, 'i').test(bu.ranch) && bu.id === steerId
    const buCant = bu ? `could not confirm the steer bunch's page (header "${bu.ranch}", bunch ${bu.id}) — nothing read` : 'tapping the bunch row did not open the bunch — nothing read'
    if (!buMine || !bu) {
      for (const n of ['65 (ruling 2): tapping a bunch row opens that bunch', '65 (ruling 2): one row per barn, highest price first', '65 (ruling 2): the difference from his own barn is exact arithmetic', '65 (ruling 2): the last eight sales are dots']) record(n, false, buCant)
    } else {
      const worthRow = b1.rows.find(r => r.id === steerId)
      record('65 (ruling 2): tapping a bunch row opens that bunch — its name, head and weight, and the same worth the row showed',
        bu.title === worthRow?.name && /300 head · 550 lb/.test(bu.detail) && bu.value === worthRow?.value && bu.back === '/markets', `"${bu.title}" · ${bu.detail} · ${bu.worth} (row ${worthRow?.worth}) · back → ${bu.back}`)
      const priced = bu.rows.filter(r => r.recent), none = bu.rows.filter(r => !r.recent)
      const prices = priced.map(r => cents(r.price))
      record('65 (ruling 2): one row per barn, five at most, highest price first, every row with a date and miles; his own barn is marked once; a barn with no recent sale comes last with no price',
        bu.fixture === 'false' && bu.rows.length >= 1 && bu.rows.length <= 5 && bu.rows.every(r => /^~[\d,]+ mi$/.test(r.miles) && /^(last sale )?[A-Z][a-z]{2} \d{1,2}$/.test(r.date))
          && prices.every((p, i) => Number.isFinite(p) && (i === 0 || p <= prices[i - 1])) && bu.rows.filter(r => r.own).length <= 1 && bu.rows.every(r => r.ownMarks === (r.own ? 1 : 0))
          && bu.rows.slice(priced.length).every(r => !r.recent) && none.every(r => r.price === null && r.noSale === 'No recent sale'),
        bu.rows.map(r => `${r.name}${r.own ? ' [own]' : ''} ${r.price ?? r.noSale} · ${r.miles} · ${r.date}${r.thin ? ' · thin' : ''}`).join(' | '))
      const own = priced.find(r => r.own)
      const diffed = priced.filter(r => r.diff !== '')
      const exact = diffed.every(r => {
        const a = Math.round(cents(r.price) * 5.5 * 300), o = Math.round(cents(own?.price ?? null) * 5.5 * 300)
        const parts = r.diff.split(' · ')
        return dollars(r.perHead) === Math.round((cents(r.price) - cents(own?.price ?? null)) * 5.5) && dollars(parts[1] ?? '') === a - o && / on 300 head$/.test(r.diff) && (a === o || /^[▲▼] /.test(r.diff))
      })
      record('65 (ruling 2): the difference from his own barn is exact arithmetic on 300 head at 550 lb — dollars a head and for the bunch — and is on no thin row and not on his own',
        (diffed.length === 0 || (!!own && exact)) && bu.rows.every(r => !(r.thin || r.own || !r.recent) || r.diff === '') && priced.filter(r => r.thin).every(r => r.price !== null && r.perHead === ''),
        diffed.length ? diffed.map(r => `${r.name}: ${r.price} vs ${own?.price} → "${r.diff}"`).join(' | ') : `no barn to difference (${priced.length} priced, ${priced.filter(r => r.thin).length} thin${own ? '' : ', his own barn has no recent sale'})`)
      record('65 (ruling 2): under the barns the last eight sales are dots — eight at most, nothing joining them, the price on the newest; no range picker, no overlay, no second axis',
        bu.dots >= 1 && bu.dots <= 8 && bu.dotJoins === 0 && bu.charts === 0 && /^\$[\d,]+\.\d{2}\/(cwt|head) [A-Z][a-z]{2} \d{1,2}$/.test(bu.newest), `${bu.dots} dots · ${bu.dotJoins} joins · ${bu.charts} chart controls · newest "${bu.newest}"`)
      record('65 (ruling 2): no sentence in the bunch says which barn to use', !TELLS.test(bu.text), (bu.text.match(TELLS) ?? ['none'])[0])
      record('65 (ruling 2): every tap target in the bunch is at least 48 px', bu.small.length === 0, bu.small.map(s => `${s.t} ${s.h}px`).join(' | '))
    }

    // The fixture barns: a 30-day-old sale, and a sale of 12 head. Off production only.
    {
      const nOld = '65 (ruling 2): a fixture barn whose only sale is 30 days old renders "No recent sale" and no price, with its date and miles'
      const nThin = '65 (ruling 2): a fixture barn that sold 12 head renders "thin" and its price, and no per-head dollars'
      if (ON_PRODUCTION) { skip(nOld, 'CAPABILITY GAP — production ignores x-barn-fixture; read on a preview'); skip(nThin, 'CAPABILITY GAP — production ignores x-barn-fixture; read on a preview') }
      else {
        const fctx = await browser.newContext({ baseURL: BASE, viewport: { width: 420, height: 900 }, extraHTTPHeaders: { ...HEADERS, 'x-barn-fixture': '1' } })
        const fp = await signIn(fctx)
        await fp.goto(`/markets?lot=${steerId}`, { waitUntil: 'domcontentloaded' })
        const fb = await readBunch(fp)
        await fctx.close()
        const sure = !!fb && new RegExp(PREFIX, 'i').test(fb.ranch) && fb.id === steerId && fb.fixture === 'true'
        const old = fb?.rows.find(r => r.slug === 'fixture-old'), thin = fb?.rows.find(r => r.slug === 'fixture-thin')
        const why = `could not confirm the fixture barns on the steer bunch (fixture ${fb?.fixture ?? 'no page'}) — nothing judged`
        record(nOld, sure && !!old && !old.recent && old.price === null && old.noSale === 'No recent sale' && /^~61 mi$/.test(old.miles) && /^last sale [A-Z][a-z]{2} \d{1,2}$/.test(old.date) && /30 days ago/.test(old.text) && old.diff === '' && fb!.rows.indexOf(old) >= fb!.rows.filter(r => r.recent).length,
          sure ? (old ? `"${old.text}"` : 'the old-sale fixture barn is not on the list') : why)
        record(nThin, sure && !!thin && thin.recent && thin.thin && /^\$[\d,]+\.\d{2}\/(cwt|head)$/.test(thin.price ?? '') && /^12 head sold/.test(thin.head) && thin.perHead === '' && thin.diff === '',
          sure ? (thin ? `"${thin.text}"` : 'the 12-head fixture barn is not on the list') : why)
      }
    }

    // A replacement-heifer bunch states what its price is, and is not.
    {
      const { data: heiferForBasis } = await admin.from('herd_lots').select('id').eq('created_by', userId).eq('class', 'heifers').maybeSingle()
      await page.goto(`/markets?fips=${HOME_FIPS}&lot=${heiferForBasis?.id}`, { waitUntil: 'domcontentloaded' })
      const hb = await readBunch(page)
      const sure = !!hb && new RegExp(PREFIX, 'i').test(hb.ranch) && hb.id === heiferForBasis?.id
      record('6B: the replacement-heifer bunch states its basis — a feeder heifer reference, not a breeding value', sure && (Number.isFinite(hb!.value) ? hb!.basis === 'Feeder heifer reference — not a breeding value' : hb!.worth === 'No price' && hb!.basis === ''),
        sure ? `${hb!.title} · ${hb!.worth} · "${hb!.basis}"` : 'could not confirm the heifer bunch — nothing read')
    }

    // ── The barn line is the only way to change the barn ──────────────────────
    {
      const PIN_SLUG = '1773'
      const pinSnap = snaps.find(s => s.slug_id === PIN_SLUG)
      const pinAge = pinSnap ? daysOld(pinSnap.report_date) : Infinity
      const bb = await openMarkets(page)
      await page.locator('[data-audit="barn-line"]').first().click({ timeout: 10_000 }).catch(() => {})
      const sheet = page.locator('[data-audit="barn-sheet"]').first()
      const opened = await sheet.waitFor({ timeout: 10_000 }).then(() => true).catch(() => false)
      const opts = opened ? await sheet.locator('[data-audit="barn-option"]').evaluateAll(els => els.map(e => ({ slug: e.getAttribute('data-slug') ?? '', on: e.getAttribute('data-on'), h: Math.round(e.getBoundingClientRect().height), t: (e.textContent ?? '').replace(/\s+/g, ' ').trim() }))) : []
      record('65 (ruling 1): tapping the barn line opens the list of barns — every barn the database holds, each with its miles, 48 px rows, the nearest marked',
        mine(bb) && bb.barnLine?.tag === 'BUTTON' && opened && opts.length === new Set(snaps.map(s => s.slug_id)).size + 1 && opts.every(o => o.h >= 48 && (o.slug === '' || /~[\d,]+ mi/.test(o.t))) && opts.filter(o => o.on === 'true').length === 1 && opts.find(o => o.on === 'true')?.slug === '',
        mine(bb) ? `${opts.length} options for ${snaps.length} barns · ${opts.map(o => `${o.t} ${o.h}px${o.on === 'true' ? ' ✓' : ''}`).join(' | ')}` : cant(bb))
      if (pinAge > FRESH_DAYS) skip('A2: picking Miles City on the barn line prices the page at Miles City', `Miles City's newest report is ${pinSnap?.report_date ?? 'missing'} — ${Number.isFinite(pinAge) ? `${pinAge} days old` : 'no data'}, past the ${FRESH_DAYS}-day window, so the pick correctly does not hold the page`)
      else {
        await sheet.locator(`[data-audit="barn-option"][data-slug="${PIN_SLUG}"]`).first().click({ timeout: 10_000 }).catch(() => {})
        await page.locator(`[data-audit="markets-board"][data-barn="${PIN_SLUG}"]`).first().waitFor({ timeout: 30_000 }).catch(() => {})
        const { data: prof } = await admin.from('operation_profiles').select('sell_barn_slug').eq('user_id', userId).maybeSingle()
        const pb = await openMarkets(page)
        record('A2: picking Miles City on the barn line saves it and prices the page at Miles City', (prof as { sell_barn_slug?: string } | null)?.sell_barn_slug === PIN_SLUG && pb.barn === PIN_SLUG && /^Miles City Livestock Commission · /.test(pb.barnLine?.text ?? ''),
          `saved ${(prof as { sell_barn_slug?: string } | null)?.sell_barn_slug} · board barn ${pb.barn} · "${pb.barnLine?.text}"`)
      }
      await page.request.patch('/api/operation-profile', { data: { sell_barn_slug: null } }).catch(() => {})
    }

    // ── The first screen holds four bunches (390 × 700) ───────────────────────
    {
      const { data: mem } = await admin.from('ranch_members').select('ranch_id').eq('user_id', userId).limit(1)
      const ranchId = (mem?.[0] as { ranch_id?: string } | undefined)?.ranch_id ?? ''
      const add = async (row: Record<string, unknown>) => String(((await admin.from('herd_lots').insert({ ranch_id: ranchId, weight_unit: 'lb', created_by: userId, updated_by: userId, ...row }).select('id').single()).data as { id?: string } | null)?.id ?? '')
      const cowsId = await add({ class: 'cows', name: 'Smoke cows', head_count: 25, avg_weight: 1100 })
      const bullsId = await add({ class: 'bulls', name: 'Smoke bulls', head_count: 4, avg_weight: 1900 })
      const yearId = await add({ class: 'yearlings', name: 'Smoke yearlings', head_count: 50, avg_weight: 650 })
      const sctx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: HEADERS })
      const sp = await signIn(sctx)
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId, cowsId, bullsId] } }).eq('user_id', userId)
      const four = await openMarkets(sp, '/markets')
      const edge = four.tabTop
      const inside = (b: Box | undefined) => !!b && b.top >= 0 && b.bottom <= edge
      record('65 (ruling 1): at 390 × 700 with four bunches followed, the total, every bunch\'s worth and move, and the barn line are inside the first screen, above the tab bar, with no scroll',
        mine(four) && four.rows.length === 4 && inside(four.total?.box) && four.rows.every(r => inside(r.box)) && inside(four.barnLine?.box) && four.overflowX === 0,
        mine(four) ? `screen ends at ${edge}px (viewport ${four.viewport}) · total ${four.total?.box.top}–${four.total?.box.bottom} · rows ${four.rows.map(r => `${r.box.top}–${r.box.bottom}`).join(' ')} · barn line ${four.barnLine?.box.top}–${four.barnLine?.box.bottom}` : cant(four))
      const cull = four.rows.filter(r => r.id === bullsId || r.id === cowsId)
      record('65: cows and bulls are rows like any other — priced or saying "No price", never a blank', mine(four) && cull.length === 2 && cull.every(r => /^(\$[\d,]+|about \$[\d,]+k?|No price)$/.test(r.worth)), cull.map(r => `${r.name} ${r.worth}`).join(' | '))
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId, cowsId, bullsId, yearId] } }).eq('user_id', userId)
      const five = await openMarkets(sp, '/markets')
      await sp.locator('[data-audit="followed-line"]').first().click({ timeout: 10_000 }).catch(() => {})
      await sp.locator('[data-audit="bunch-rows-more"]').first().waitFor({ timeout: 10_000 }).catch(() => {})
      const after = await sp.evaluate(READ_BOARD) as Board
      record('65 (ruling 1): a fifth followed bunch is not a fifth row — four rows, then "All bunches", which opens to the fifth and to every bunch on the ranch',
        mine(five) && five.rows.length === 4 && five.moreRows === 0 && /^All bunches 5 of 5/.test(five.all?.line ?? '') && five.all?.open === 'false' && after.moreRows === 1 && after.all?.toggles === 5,
        `closed: ${five.rows.length} rows · "${five.all?.line}" · open: ${after.moreRows} more row(s), ${after.all?.toggles} bunches listed`)
      // The bull bunch, opened: a slaughter price says what it is.
      await sp.goto(`/markets?lot=${bullsId}`, { waitUntil: 'domcontentloaded' })
      const bull = await readBunch(sp)
      record('A5: a bull bunch priced off slaughter bulls says "Slaughter bull reference — not a breeding value"', !!bull && bull.id === bullsId && (Number.isFinite(bull.value) ? bull.basis === 'Slaughter bull reference — not a breeding value' : bull.worth === 'No price'), bull ? `${bull.worth} · "${bull.basis}"` : 'no bunch page')
      await sctx.close()
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId] } }).eq('user_id', userId)
      await admin.from('herd_lots').delete().in('id', [cowsId, bullsId, yearId])
    }

    // ── Phone widths: no sideways scroll, 48 px targets, the text floor — measured ──
    const MEASURE = `(function(){
      var roots = Array.from(document.querySelectorAll('[data-audit="markets-board"],[data-audit="bunch-view"],[data-audit="markets-more"]'));
      var small = [];
      roots.forEach(function(root){ Array.from(root.querySelectorAll('button, select, a[href], summary')).forEach(function(el){ var b = el.getBoundingClientRect(); if (b.height > 0 && b.height < 48) small.push((el.textContent||'').trim().slice(0,24) + ' ' + Math.round(b.height) + 'px') }) });
      return { roots: roots.length, overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: small.slice(0, 8), smallCount: small.length };
    })()`
    for (const width of [320, 360, 375, 390, 430]) {   // Block 6B: 360 added as its own check
      const mctx = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: HEADERS })
      const mp = await signIn(mctx)
      const mb = await openMarkets(mp)
      await mp.locator('[data-audit="markets-more-summary"]').first().click().catch(() => {})
      await mp.waitForTimeout(600)
      const m = await mp.evaluate(MEASURE) as { roots: number; overflowX: number; small: string[]; smallCount: number }
      const sure = mine(mb) && m.roots >= 2
      record(`${width}px: no horizontal page scroll on Markets, the fold open`, sure && m.overflowX === 0, sure ? `overflow ${m.overflowX}px` : cant(mb))
      record(`${width}px: every Markets control ≥ 48 px`, sure && m.smallCount === 0, sure ? m.small.join(' | ') : cant(mb))
      // Phase A1 — measured from the painted page: no text under 14 px, no text pair under
      // 4.5:1, and navigation / answers at 7:1 (computed color vs the composited backdrop).
      const ta = await mp.evaluate(`${TEXT_AUDIT}(${JSON.stringify({ minPx: 14, minRatio: 4.5, essentialRatio: 7, root: 'main' })})`) as TextAudit & { tinyCount: number; lowCount: number; lowEssentialCount: number }
      record(`${width}px: no text under 14 px on the Markets view`, ta.tinyCount === 0, ta.tiny.slice(0, 4).map(n => `${n.px}px "${n.text.slice(0, 24)}"`).join(' | '))
      record(`${width}px: every text pair ≥ 4.5:1 on the Markets view`, ta.lowCount === 0, ta.low.slice(0, 4).map(n => `${n.ratio}:1 "${n.text.slice(0, 24)}"`).join(' | '))
      record(`${width}px: navigation and answers ≥ 7:1 on the Markets view`, ta.lowEssentialCount === 0, ta.lowEssential.slice(0, 4).map(n => `${n.ratio}:1 "${n.text.slice(0, 24)}"`).join(' | '))
      await mp.goto(`/markets?lot=${steerId}`, { waitUntil: 'domcontentloaded' })
      const wb = await readBunch(mp)
      record(`${width}px: the bunch — no horizontal scroll, every tap target ≥ 48 px`, !!wb && wb.id === steerId && wb.overflowX === 0 && wb.small.length === 0, wb ? `overflow ${wb.overflowX}px · ${wb.small.map(s => `${s.t} ${s.h}px`).join(' | ') || 'no small target'}` : 'no bunch page — nothing read')
      if (width === 390 && process.env.SHOT_DIR) await mp.screenshot({ path: `${process.env.SHOT_DIR}/markets-bunch-390.png`, fullPage: true }).catch(() => {})
      await mctx.close()
    }

    // A4: My Counties (desktop header, signed in) is a 48 px target.
    {
        const dc = await browser.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, extraHTTPHeaders: HEADERS })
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

      // Unfollow the heifers on Markets: All bunches opens the list, and the row is the control.
      const before = await openMarkets(page)
      await page.locator('[data-audit="followed-line"]').first().click().catch(() => {})
      await page.locator(`[data-audit="followed-row"][data-id="${heiferId}"]`).click({ timeout: 10_000 }).catch(() => {})
      const unfollowed = await waitDb(ids => ids.length === 1 && ids[0] === steerId)
      const one = await openMarkets(page)
      record('40/65: unfollowing a bunch under All bunches takes it off the page — one row, the total is that bunch, the line counts it',
        unfollowed && mine(one) && one.rows.length === 1 && one.rows[0].id === steerId && one.total?.value === one.rows[0].value && /^All bunches 1 of 2/.test(one.all?.line ?? ''),
        `db ${unfollowed} · rows ${one.rows.map(r => r.name).join(', ')} · total ${one.total?.text} · line "${before.all?.line}" → "${one.all?.line}"`)

      // The unfollowed bunch's Cattle row: one tap follows it and lands on Markets, on that bunch.
      await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
      const heiferLink = page.locator(`#lot-${heiferId} [data-audit="lot-market-link"]`).first()
      const heiferLinkText = (await heiferLink.innerText().catch(() => '')).trim()
      await heiferLink.click({ timeout: 10_000 }).catch(() => {})
      const landed = await page.waitForURL(/\/markets\?lot=/, { timeout: 20_000 }).then(() => true).catch(() => false)
      const refollowed = await waitDb(ids => ids.includes(heiferId) && ids.includes(steerId))
      const landedOn = landed ? await readBunch(page) : null
      record('40/65: an unfollowed bunch\'s Cattle row says Follow on Markets — one tap follows it and lands on that bunch', /^Follow on Markets/.test(heiferLinkText) && landed && refollowed && landedOn?.id === heiferId, `"${heiferLinkText}" · landed ${landed} on bunch ${landedOn?.id === heiferId ? 'heifers' : landedOn?.id ?? 'none'} · db ${refollowed} · ${page.url().replace(BASE, '')}`)

      // Nothing followed: the barn's two classes, and the list of bunches standing open; nothing of his is priced.
      await admin.from('operation_profiles').update({ herd: { followed: [] } }).eq('user_id', userId)
      const none = await openMarkets(page)
      record('40/65: with nothing followed the list of bunches stands open, no bunch is priced, and the page shows steers and heifers at 500–600 lb with the barn line',
        mine(none) && none.all?.open === 'true' && none.all.toggles === 2 && none.rows.length === 0 && none.total === null && none.classRows.length >= 1 && none.classRows.every(c => / · 500–600 lb \$[\d,]+\.\d{2}\/cwt/.test(c.text) && c.dots >= 1 && c.dots <= 6) && !!none.barnLine,
        `open ${none.all?.open} · ${none.all?.toggles} bunches listed · ${none.rows.length} priced rows · ${none.classRows.map(c => c.text).join(' | ')} · "${none.barnLine?.text}"`)

      // A stale id (a deleted or split bunch) never paints a row and never breaks the page.
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, randomUUID()] } }).eq('user_id', userId)
      const stale = await openMarkets(page)
      record('40: a stale id in the followed list paints nothing — the live bunch is priced, no empty row, the line counts one', mine(stale) && stale.rows.length === 1 && Number.isFinite(stale.rows[0].value) && /^All bunches 1 of 2/.test(stale.all?.line ?? '') && stale.pricedCount === '', `rows ${stale.rows.length} · worth "${stale.rows[0]?.worth}" · line "${stale.all?.line}" · "${stale.pricedCount}"`)

      // A ranch with no bunches at all: the two classes, the barn line, and the one line.
      const { data: keep } = await admin.from('herd_lots').select('*').eq('created_by', userId)
      await admin.from('herd_lots').delete().eq('created_by', userId)
      const empty = await openMarkets(page)
      record('65 (ruling 1): a ranch with no bunches sees the barn line, steers and heifers at 500–600 lb with their dots, and "Add a bunch to see what yours are worth."',
        mine(empty) && empty.rows.length === 0 && empty.total === null && empty.classRows.length >= 1 && !!empty.barnLine && /^Add a bunch to see what yours are worth\. New bunch$/.test(empty.addBunch) && empty.locked === 0,
        `${empty.classRows.map(c => c.text).join(' | ')} · "${empty.barnLine?.text}" · "${empty.addBunch}"`)
      if (keep?.length) await admin.from('herd_lots').insert(keep)
      await admin.from('operation_profiles').update({ herd: { followed: [steerId, heiferId] } }).eq('user_id', userId)
    }

    // ── Signed out: the same two classes and the barn line, then the invitation ──
    {
      const octx = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 700 }, extraHTTPHeaders: HEADERS })
      const op = await octx.newPage()
      const out = await openMarkets(op, `/dashboard?fips=${HOME_FIPS}&view=markets`)
      await octx.close()
      record('65 (ruling 1): signed out — steers and heifers at 500–600 lb, the barn line as plain words (nothing to tap that does nothing), then the one invitation; no bunch, no total',
        out.title === 'Markets' && out.ranch === '' && out.classRows.length >= 1 && out.classRows.every(c => c.dots >= 1) && !!out.barnLine && out.barnLine.tag !== 'BUTTON' && out.barnLine.can === 'false' && out.locked === 1 && out.rows.length === 0 && out.total === null && out.joins === 0,
        `title "${out.title}" · ${out.classRows.map(c => c.text).join(' | ')} · barn line <${out.barnLine?.tag.toLowerCase()}> "${out.barnLine?.text}" · ${out.locked} invitation`)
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
        await pp.locator('[data-audit="markets-board"]').first().waitFor({ timeout: 60_000 }).catch(() => {})
        await pp.locator('[data-audit="markets-more"]').first().waitFor({ timeout: 30_000 }).catch(() => {})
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
  console.log(`\n${results.length - fails - skips} PASS · ${fails} FAIL${skips ? ` · ${skips} SKIP` : ''}${fails ? '  — BLOCKED' : ''}${ranchTail()}  —  ${suiteIdentity()}\n`)
  process.exit(fails ? 1 : 0)
}
main().catch(async err => { console.error('\nsmoke crashed:', err instanceof Error ? err.message : err); try { await teardown('after crash') } catch {} ; process.exit(2) })
