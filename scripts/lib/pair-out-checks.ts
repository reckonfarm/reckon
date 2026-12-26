// ─── Calving: pair out, and what is left — the checks (Block 72) ──────────────
// Fast tier section 31 (ONLY=72), on its own SMOKE-FAST ranch: one owner, and
// four bunches — Heavies (Cows, 412), North pairs (Pairs, 215), South pairs
// (Pairs, 30) and Yearlings (100). One pair-out already stands on the record:
// 203 out of Heavies into North pairs on Mar 1 of this year (615 and 12 before
// it), so today's 12 make "215 paired out of Heavies since Mar 1."
//
//   320, Heavies → North pairs (a pair-out)
//     a. the card's Calving line before anything is touched; Today has no row;
//     b. the sheet: "Pair out", "How many pairs?", every bunch with its class and
//        head, the bunches of pairs first, "+ New bunch of pairs" last; 700 is
//        refused in the database's words and Save does nothing; 12 reads
//        "400 left in Heavies." as typed;
//     c. the receipt's three lines, word for word; both bunches on the ranch;
//     d. the card's Calving line and Today's row, as painted;
//     e. second use, from Today's row: North pairs is picked already; 9 and Save;
//     f. Undo puts BOTH bunches back, and the line and the row read right again;
//     g. the record's one line; the pair-out is not a count.
//   390, North pairs → South pairs (a plain move), with no signal
//     h. "Move some to another bunch", "How many?"; saved with no signal: the
//        ordinary save word, and both cards show the new numbers on the phone;
//     i. with signal: "Sent" and its two lines; both cards still read the new
//        numbers — the move is counted once, never twice;
//     j. the copy holds both rows and the four new columns, and README names them.
//
// The order's words are written out here and never imported from the app.

import type { Browser, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { copyFaults, openCopy, parseCsv, type OpenedCopy } from './ranch-copy-checks'
import { madeRanch } from './ranch-sweep'

export const PAIR_OUT_EMAIL = 'smoke-fast-calving@dryline.farm'

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
}

const TZ = 'America/Denver'
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric' })

export async function pairOutChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const RANCH = `${PREFIX} calving ranch`
  const HEAVIES = `${PREFIX} Heavies`, NORTH = `${PREFIX} North pairs`, SOUTH = `${PREFIX} South pairs`, YEARLINGS = `${PREFIX} Yearlings`
  const newCtx = (width: number) => browser.newContext({ baseURL: BASE, viewport: { width, height: 780 }, locale: 'en-US', timezoneId: TZ, serviceWorkers: 'block', hasTouch: true, isMobile: true, extraHTTPHeaders: HDR })
  const c320 = await newCtx(320), c390 = await newCtx(390)
  try {
    // ── the fixture ──
    const errs: string[] = []
    const step = async (what: string, p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) errs.push(`${what}: ${error.message}`) }
    const uid = (await admin.auth.admin.createUser({ email: PAIR_OUT_EMAIL, email_confirm: true, user_metadata: { smoke: true } })).data?.user?.id ?? ''
    if (!uid) errs.push('the owner could not be made')
    // The standing pair-out: Mar 1 of this year at noon on the ranch — or, run before Mar 2, the first hour of this year.
    const now = new Date()
    const year = Number(now.toLocaleDateString('en-US', { timeZone: TZ, year: 'numeric' }))
    const mar1 = `${year}-03-01T19:00:00.000Z`
    const FIRST = now.getTime() > Date.parse(mar1) + 86_400_000 ? mar1 : `${year}-01-01T07:30:00.000Z`
    const SINCE = dayOf(FIRST)
    const anchorAt = new Date(Date.parse(FIRST) - 20 * 60_000).toISOString()
    let ranch = ''
    const heavies = randomUUID(), north = randomUUID(), south = randomUUID(), yearlings = randomUUID(), seeded = randomUUID()
    if (uid) {
      await step('profile', admin.from('profiles').upsert({ id: uid, email: PAIR_OUT_EMAIL, display_name: `${PREFIX} Owner`, home_county_fips: '30069' }))
      const { data: r, error } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
      if (error) errs.push(`ranch: ${error.message}`)
      ranch = (r as { id: string } | null)?.id ?? ''
      madeRanch(ranch)
    }
    if (ranch) {
      await step('owner', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
      const ev = (id: string, type: string, ts: string, payload: Record<string, unknown>) => ({ id, user_id: uid, ranch_id: ranch, device_id: null, type, ts, schema_version: 1, payload: { source: 'manual', schema_version: 1, ...payload } })
      // Made in this order so the page lists them in it. Every bunch needs its anchor, a hand-inserted one too.
      let made = Date.now() - 4 * 60_000
      for (const [id, name, klass, head] of [[heavies, HEAVIES, 'cows', 615], [north, NORTH, 'pairs', 12], [south, SOUTH, 'pairs', 30], [yearlings, YEARLINGS, 'yearlings', 100]] as const) {
        await step(`bunch ${name}`, admin.from('herd_lots').insert({ id, ranch_id: ranch, class: klass, name, head_count: head, avg_weight: null, weight_unit: 'lb', created_by: uid, updated_by: uid, created_at: new Date(made += 30_000).toISOString() }))
        await step(`head ${name}`, admin.from('events').insert(ev(randomUUID(), 'head_count_set', anchorAt, { lot_id: id, reason: 'created', head_after: head, head_before: null })))
      }
      // The pair-out that already stands, written the way the database writes one; the projection carries both bunches to 412 and 215.
      await step('the standing pair-out', admin.from('events').insert(ev(seeded, 'group_action', FIRST, {
        place_id: null, action: 'split', counted: 615, stayed: 412, moved: 203, source_lot_id: heavies, source_name: HEAVIES, source_head_before: 615, source_head_after: 412,
        results: [{ lot_id: north, name: NORTH, head: 203, created: false, head_before: 12, head_after: 215 }],
      })))
    }
    const seedErr = errs.join(' · ')

    // ── readers ──
    const headOf = async (id: string) => ((await admin.from('herd_lots').select('head_count').eq('id', id).maybeSingle()).data as { head_count?: number } | null)?.head_count ?? null
    const headsNow = async () => `${await headOf(heavies)} / ${await headOf(north)} / ${await headOf(south)}`
    const workings = async () => {
      const { data } = await admin.from('events').select('id, payload, deleted_at').eq('ranch_id', ranch).eq('type', 'group_action').neq('id', seeded).order('ingested_at')
      return (data ?? []) as { id: string; payload: Record<string, unknown>; deleted_at: string | null }[]
    }
    const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
    const painted = async (pg: Page, sel: string) => { const l = pg.locator(sel).locator('visible=true').first(); return (await l.count()) ? clean(await l.innerText().catch(() => '')) : '' }
    const strip = (pg: Page) => pg.locator('[data-audit="save-strip"]').locator('visible=true').first()
    const waitWord = async (pg: Page, label: string, word: string, ms = 45_000): Promise<string> => {
      const until = Date.now() + ms
      let last = ''
      while (Date.now() < until) {
        const s = strip(pg)
        if (await s.count() && ((await s.getAttribute('data-label').catch(() => '')) ?? '').includes(label)) {
          last = clean(await s.locator('[data-save-word]').first().innerText().catch(() => ''))
          if (last === word) return last
        }
        await pg.waitForTimeout(150)
      }
      return last || '(no strip for this record)'
    }
    const receiptLines = async (pg: Page) => (await strip(pg).locator('[data-audit="receipt-balance"], [data-audit="receipt-line"]').allInnerTexts().catch(() => [] as string[])).map(clean)
    /** Everything in the given box: 48 px controls, nothing shouted, nothing cut off or off the screen, the page not scrolling sideways. */
    const layout = (pg: Page, box: string, controls: string, words: string) => pg.evaluate(`(function(){
      var roots = Array.prototype.slice.call(document.querySelectorAll(${JSON.stringify(box)})).filter(function(e){ return e.getClientRects().length > 0 });
      var s = roots[0]; if (!s) return null;
      var bs = Array.prototype.slice.call(s.querySelectorAll(${JSON.stringify(controls)})).filter(function(e){ return e.getClientRects().length > 0 });
      var ls = Array.prototype.slice.call(s.querySelectorAll(${JSON.stringify(words)})).filter(function(e){ return e.getClientRects().length > 0 });
      var all = bs.concat(ls);
      return {
        low: bs.filter(function(b){ return b.getBoundingClientRect().height < 47.5 }).length,
        shout: all.filter(function(e){ return getComputedStyle(e).textTransform !== 'none' }).length,
        out: all.filter(function(e){ var r = e.getBoundingClientRect(); return r.right > window.innerWidth + 0.5 || r.left < -0.5 }).length,
        over: document.documentElement.scrollWidth - window.innerWidth
      };
    })()`).catch(() => null) as Promise<{ low: number; shout: number; out: number; over: number } | null>
    const laidOut = (l: Awaited<ReturnType<typeof layout>>) => !!l && l.low === 0 && l.shout === 0 && l.out === 0 && l.over <= 0
    const sayLayout = (l: Awaited<ReturnType<typeof layout>>) => l ? `under 48 px ${l.low} · shouted ${l.shout} · off the screen ${l.out} · sideways ${l.over}` : 'not on screen'

    /** The bunches page, and proof it is this ranch's: all four bunches by name. */
    const cattle = async (pg: Page) => {
      await pg.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.locator('[data-audit="lot-row"]').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
      const names = clean((await pg.locator('[data-audit="lot-row"]').allInnerTexts().catch(() => [] as string[])).join(' | '))
      return [HEAVIES, NORTH, SOUTH, YEARLINGS].every(n => names.includes(n))
    }
    const signIn = async (pg: Page) => {
      const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: PAIR_OUT_EMAIL })
      await pg.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/ranch/cattle`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      return cattle(pg)
    }
    const card = (pg: Page, id: string) => pg.locator(`#lot-${id}`).first()
    const cardHead = async (pg: Page, id: string) => clean(await card(pg, id).locator('[data-audit="lot-head"]').first().innerText().catch(() => '')).replace(/[^0-9]/g, '')
    const calving = async (pg: Page, id: string) => (await card(pg, id).locator('[data-audit="lot-calving"]').count()) ? clean(await card(pg, id).locator('[data-audit="lot-calving"]').first().innerText().catch(() => '')) : ''
    /** Hold the bunch's row (a right-click opens the same sheet), and read what it offers. */
    const rowActions = async (pg: Page, id: string) => {
      await card(pg, id).click({ button: 'right', position: { x: 12, y: 12 }, timeout: 10_000 }).catch(() => {})
      await pg.locator('[data-audit="row-actions-sheet"]').first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
      return (await pg.locator('[data-audit="row-actions-sheet"] button').allInnerTexts().catch(() => [] as string[])).map(clean)
    }
    const pickAction = async (pg: Page, words: string) => {
      await pg.locator('[data-audit="row-actions-sheet"] [data-audit="row-action-extra"]').filter({ hasText: new RegExp(`^${words}$`) }).first().click({ timeout: 10_000 }).catch(() => {})
      await pg.locator('[data-audit="join-head"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
    }
    const sheet = (pg: Page) => pg.locator('[data-audit="record-sheet"]').first()
    const typeHead = (pg: Page, v: string) => pg.locator('[data-audit="join-head"]').first().fill(v, { timeout: 10_000 }).catch(() => {})
    const save = (pg: Page) => pg.locator('[data-audit="record-save"]').first().click({ timeout: 10_000 }).catch(() => {})
    const today = async (pg: Page) => {
      await pg.goto('/today', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.locator('[data-audit="calving-row"], [data-audit="feeding-card"], [data-audit="record-fab"], [data-audit="record-button"]').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
      await pg.waitForTimeout(2_500)   // the row streams in its own box
      return (await pg.locator('[data-audit="calving-row"]').allInnerTexts().catch(() => [] as string[])).map(clean)
    }

    // ═══ 320 — Heavies → North pairs ═══
    const pg = await c320.newPage()
    const mine = (await signIn(pg)) && !seedErr && !!ranch
    const notMine = `could not confirm the ranch or its fixture (${seedErr ? `fixture: ${seedErr.slice(0, 200)}` : 'the bunches page does not name all four bunches'}) — nothing read`
    const guard = (detail: string) => (mine ? detail : notMine)

    // a — before anything is touched
    {
      const line = mine ? await calving(pg, heavies) : '', other = mine ? await calving(pg, north) : ''
      const want = `Calving: 203 paired out since ${SINCE} · 412 left.`
      record('72 (a): the bunch with a standing pair-out this year says so on its card, in one line — and the bunch they went into says nothing',
        mine && line === want && other === '' && await headOf(heavies) === 412 && await headOf(north) === 215, guard(`"${line}" · want "${want}" · North pairs' line "${other}" · on the ranch ${await headsNow()}`))
    }
    // b — the sheet
    {
      const offered = mine ? await rowActions(pg, heavies) : []
      if (mine) await pickAction(pg, 'Pair out')
      const heading = mine ? clean(await sheet(pg).locator('h1, h2, h3').first().innerText().catch(() => '')) : ''
      const label = mine ? clean(await sheet(pg).locator('label').filter({ has: pg.locator('[data-audit="join-head"]') }).first().innerText().catch(() => '')) : ''
      const chips = mine ? (await sheet(pg).locator('[data-audit="join-to"] button').allInnerTexts().catch(() => [] as string[])).map(clean) : []
      const wantChips = [`${NORTH} · Pairs · 215 head`, `${SOUTH} · Pairs · 30 head`, `${YEARLINGS} · Yearlings · 100 head`, '+ New bunch of pairs']
      const picked = mine ? await sheet(pg).locator('[data-audit="join-to"] [aria-checked="true"]').count() : -1
      record('72 (b): at 320 a bunch of cows offers "Pair out"; the sheet is headed "Pair out" and asks "How many pairs?", then every other bunch with its class and head, the bunches of pairs first and "+ New bunch of pairs" last — none picked the first time',
        mine && offered.includes('Pair out') && !offered.includes('Move some to another bunch') && heading === 'Pair out' && label === 'How many pairs?' && JSON.stringify(chips) === JSON.stringify(wantChips) && picked === 0,
        guard(`row offers ${JSON.stringify(offered)} · heading "${heading}" · "${label}" · chips ${JSON.stringify(chips)} · picked ${picked}`))

      if (mine) await typeHead(pg, '700')
      const refusal = mine ? await painted(pg, '[data-audit="join-refusal"]') : ''
      const before = mine ? (await workings()).length : -1
      if (mine) { await sheet(pg).locator(`[data-audit="join-to-option"][data-lot="${north}"]`).first().click({ timeout: 10_000 }).catch(() => {}); await save(pg); await pg.waitForTimeout(1_500) }
      const stillOpen = mine ? await sheet(pg).isVisible().catch(() => false) : false
      const strips = mine ? await pg.locator('[data-audit="save-strip"]').locator('visible=true').count() : -1
      record('72 (b): more than the bunch holds is refused under the number in the database\'s own words, and Save does nothing — the sheet stays, nothing is kept, nothing reaches the ranch',
        mine && refusal === '700 head cannot leave a bunch of 412.' && stillOpen && strips === 0 && before === 0 && (await workings()).length === 0 && await headOf(heavies) === 412,
        guard(`"${refusal}" · sheet still open ${stillOpen ? 'yes' : 'NO'} · save strips ${strips} · workings on the ranch ${mine ? (await workings()).length : '?'} · Heavies ${await headOf(heavies)}`))

      if (mine) await typeHead(pg, '12')
      const left = mine ? await painted(pg, '[data-audit="join-left"]') : ''
      const lay = mine ? await layout(pg, '[data-audit="record-sheet"]', '[data-audit^="join-"]:is(button, input), [data-audit="record-save"]', '[data-audit="join-left"], [data-audit="join-refusal"], [data-audit="join-to"] button') : null
      const saveWords = mine ? await painted(pg, '[data-audit="record-save"]') : ''
      record('72 (b): typing 12 reads "400 left in Heavies." under the number, as painted — 48 px controls, nothing shouted, nothing off the screen, no sideways scroll at 320',
        mine && left === `400 left in ${HEAVIES}.` && laidOut(lay) && saveWords === 'Record the pair-out', guard(`"${left}" · Save says "${saveWords}" · ${sayLayout(lay)}`))
    }
    // c — the receipt
    const LINE1 = `Paired out · 12 pairs · ${HEAVIES} → ${NORTH} · 400 left`
    {
      if (mine) await save(pg)
      const word = mine ? await waitWord(pg, LINE1, 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : [], lay = mine ? await layout(pg, '[data-audit="save-strip"]', '[data-audit="take-back"]', '[data-audit="receipt-balance"], [data-audit="receipt-line"], [data-save-word]') : null
      const want = [`12 pairs out to ${NORTH}.`, `400 left in ${HEAVIES}. ${NORTH} is now 227.`, `215 paired out of ${HEAVIES} since ${SINCE}.`]
      const undo = mine ? clean(await strip(pg).locator('[data-audit="take-back"]').first().innerText().catch(() => '')) : ''
      const made = mine ? await workings() : []
      const p = made[0]?.payload ?? {}, r0 = ((p.results as Record<string, unknown>[] | undefined) ?? [])[0] ?? {}
      record('72 (c): at 320 the receipt reads its three lines word for word under "Sent", with "Undo this" — nothing shouted or off the screen',
        mine && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(want) && undo === 'Undo this' && laidOut(lay), guard(`${word} · painted ${JSON.stringify(lines)} · [${undo}] · ${sayLayout(lay)}`))
      record('72 (c): one working on the ranch, holding both bunches before and after — Heavies 412 → 400, North pairs 215 → 227, no new bunch — and both bunches read so',
        mine && made.length === 1 && p.action === 'split' && p.source_head_before === 412 && p.source_head_after === 400 && r0.lot_id === north && r0.created === false && r0.head_before === 215 && r0.head_after === 227 && await headOf(heavies) === 400 && await headOf(north) === 227,
        guard(`workings ${made.length} · source ${p.source_head_before} → ${p.source_head_after} · destination ${r0.head_before} → ${r0.head_after} · created ${String(r0.created)} · on the ranch ${await headsNow()}`))
    }
    // d — the card and Today
    {
      const onPage = mine ? await cattle(pg) : false
      const line = mine ? await calving(pg, heavies) : ''
      const hH = mine ? await cardHead(pg, heavies) : '', hN = mine ? await cardHead(pg, north) : ''
      const counts = mine ? await card(pg, heavies).locator('[data-audit="lot-counts"]').count() : -1
      const want = `Calving: 215 paired out since ${SINCE} · 400 left.`
      record('72 (d): the card reads "Calving: 215 paired out since <day> · 400 left.", both cards carry the new head — and the pair-out is not a count: the bunch has no Counts',
        mine && onPage && line === want && hH === '400' && hN === '227' && counts === 0, guard(`"${line}" · cards ${hH} / ${hN} · Counts lists on Heavies ${counts}`))
      const rows = mine ? await today(pg) : []
      const row = pg.locator(`[data-audit="calving-row"][data-lot="${heavies}"]`).first()
      const words = mine ? clean(await row.locator('[data-audit="calving-row-words"]').innerText().catch(() => '')) : ''
      const btn = mine ? await row.locator('[data-audit="calving-pair-out"]').boundingBox().catch(() => null) : null
      const btnWords = mine ? clean(await row.locator('[data-audit="calving-pair-out"]').innerText().catch(() => '')) : ''
      const order = mine ? await pg.evaluate(`(function(){ var f = document.querySelector('[data-audit="feeding-card"]'), c = document.querySelector('[data-audit="calving-card"]'); if (!c) return 'no calving card'; if (!f) return 'no feeding card on this ranch'; return f.getBoundingClientRect().top < c.getBoundingClientRect().top ? 'below feeding' : 'ABOVE FEEDING' })()`).catch(() => '?') as string : '?'
      const lay = mine ? await layout(pg, '[data-audit="calving-card"]', '[data-audit="calving-pair-out"]', '[data-audit="calving-row-words"]') : null
      record('72 (d): Today at 320 has one row for the bunch paired out of — "Heavies · 400 left" and a "Pair out" button of 48 px or more — and none for any other bunch',
        mine && rows.length === 1 && words === `${HEAVIES} · 400 left` && btnWords === 'Pair out' && !!btn && btn.height >= 47.5 && laidOut(lay) && order !== 'ABOVE FEEDING',
        guard(`rows ${rows.length} · "${words}" · [${btnWords}] ${btn ? Math.round(btn.height) : 0}px · ${order} · ${sayLayout(lay)}`))
    }
    // e — second use, from Today's row
    const LINE2 = `Paired out · 9 pairs · ${HEAVIES} → ${NORTH} · 391 left`
    {
      if (mine) await pg.locator(`[data-audit="calving-row"][data-lot="${heavies}"] [data-audit="calving-pair-out"]`).first().click({ timeout: 10_000 }).catch(() => {})
      if (mine) await pg.locator('[data-audit="join-head"]').first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
      if (mine) await pg.locator('[data-audit="join-to"] [aria-checked="true"]').first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
      const picked = mine ? (await sheet(pg).locator('[data-audit="join-to"] [aria-checked="true"]').allInnerTexts().catch(() => [] as string[])).map(clean) : []
      if (mine) await typeHead(pg, '9')
      const left = mine ? await painted(pg, '[data-audit="join-left"]') : ''
      if (mine) await save(pg)
      const word = mine ? await waitWord(pg, LINE2, 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : []
      const want = [`9 pairs out to ${NORTH}.`, `391 left in ${HEAVIES}. ${NORTH} is now 236.`, `224 paired out of ${HEAVIES} since ${SINCE}.`]
      record('72 (e): second use, from Today\'s row — the bunch picked last time is picked already, so it is the number and Save: "391 left in Heavies." as typed, then the three lines',
        mine && JSON.stringify(picked) === JSON.stringify([`${NORTH} · Pairs · 227 head`]) && left === `391 left in ${HEAVIES}.` && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(want) && await headOf(heavies) === 391 && await headOf(north) === 236,
        guard(`picked already ${JSON.stringify(picked)} · "${left}" · ${word} · painted ${JSON.stringify(lines)} · on the ranch ${await headsNow()}`))
    }
    // f — Undo puts both back
    {
      if (mine) await strip(pg).locator('[data-audit="take-back"]').first().click({ timeout: 10_000 }).catch(() => {})
      let back = false
      for (let i = 0; mine && i < 40 && !back; i++) { await pg.waitForTimeout(500); back = await headOf(heavies) === 400 && await headOf(north) === 227 }
      const made = mine ? await workings() : []
      const second = made.find(w => ((w.payload.results as { head?: number }[] | undefined) ?? [])[0]?.head === 9)
      const rows = mine ? await today(pg) : []
      const onPage = mine ? await cattle(pg) : false
      const line = mine ? await calving(pg, heavies) : ''
      record('72 (f): Undo on the second pair-out puts BOTH bunches back — Heavies 400, North pairs 227 — the working in the trash, not gone; the card\'s line and Today\'s row read 215 and 400 again',
        mine && back && !!second?.deleted_at && onPage && line === `Calving: 215 paired out since ${SINCE} · 400 left.` && rows.length === 1 && rows[0].startsWith(`${HEAVIES} · 400 left`),
        guard(`on the ranch ${await headsNow()} · in the trash ${second?.deleted_at ? 'yes' : 'NO'} · "${line}" · Today ${JSON.stringify(rows)}`))
    }
    // g — the record
    {
      if (mine) await pg.goto('/ranch/activity', { waitUntil: 'domcontentloaded' }).catch(() => {})
      if (mine) await pg.getByText(LINE1, { exact: false }).first().waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
      const body = mine ? clean(await pg.locator('main').first().innerText().catch(() => '')) : ''
      record('72 (g): the record says it in one line — "Paired out · 12 pairs · Heavies → North pairs · 400 left" — and the pair-out that was undone is not on it',
        mine && body.includes(LINE1) && !body.includes(LINE2), guard(`first line ${body.includes(LINE1) ? 'there' : 'NOT THERE'} · undone line ${body.includes(LINE2) ? 'STILL THERE' : 'gone'}`))
    }
    await pg.close().catch(() => {})

    // ═══ 390 — North pairs → South pairs, with no signal ═══
    const p2 = await c390.newPage()
    const mine2 = mine && await signIn(p2)
    const guard2 = (detail: string) => (mine2 ? detail : mine ? 'the 390 phone could not confirm the ranch — nothing read' : notMine)
    const LINE3 = `Moved to a bunch · 5 head · ${NORTH} → ${SOUTH} · 222 left`
    // h — saved with no signal
    {
      const offered = mine2 ? await rowActions(p2, north) : []
      if (mine2) await pickAction(p2, 'Move some to another bunch')
      const heading = mine2 ? clean(await sheet(p2).locator('h1, h2, h3').first().innerText().catch(() => '')) : ''
      const label = mine2 ? clean(await sheet(p2).locator('label').filter({ has: p2.locator('[data-audit="join-head"]') }).first().innerText().catch(() => '')) : ''
      const newChip = mine2 ? await sheet(p2).locator('[data-audit="join-to-new"]').count() : -1
      if (mine2) await c390.setOffline(true)
      if (mine2) { await typeHead(p2, '5'); await sheet(p2).locator(`[data-audit="join-to-option"][data-lot="${south}"]`).first().click({ timeout: 10_000 }).catch(() => {}) }
      const left = mine2 ? await painted(p2, '[data-audit="join-left"]') : ''
      const lay = mine2 ? await layout(p2, '[data-audit="record-sheet"]', '[data-audit^="join-"]:is(button, input), [data-audit="record-save"]', '[data-audit="join-left"], [data-audit="join-refusal"], [data-audit="join-to"] button') : null
      if (mine2) await save(p2)
      const dark = mine2 ? await waitWord(p2, LINE3, 'Saved', 15_000) : ''
      const hN = mine2 ? await cardHead(p2, north) : '', hS = mine2 ? await cardHead(p2, south) : ''
      const onRanch = mine2 ? (await workings()).filter(w => !w.deleted_at).length : -1
      record('72 (h): at 390 any other bunch offers "Move some to another bunch"; the sheet asks "How many?" and has no new-bunch chip; "222 left in North pairs." as typed',
        mine2 && offered.includes('Move some to another bunch') && !offered.includes('Pair out') && heading === 'Move some to another bunch' && label === 'How many?' && newChip === 0 && left === `222 left in ${NORTH}.` && laidOut(lay),
        guard2(`row offers ${JSON.stringify(offered)} · heading "${heading}" · "${label}" · new-bunch chips ${newChip} · "${left}" · ${sayLayout(lay)}`))
      record('72 (h): saved with no signal it says the ordinary word, "Saved", with nothing on the ranch yet — and both cards show the new numbers on the phone: North pairs 222, South pairs 35',
        mine2 && dark === 'Saved' && hN === '222' && hS === '35' && onRanch === 1 && await headOf(north) === 227 && await headOf(south) === 30,
        guard2(`"${dark}" · cards ${hN} / ${hS} · standing workings on the ranch ${onRanch} (the first pair-out only) · on the ranch ${await headOf(north)} / ${await headOf(south)}`))
    }
    // i — with signal
    {
      if (mine2) await c390.setOffline(false)
      const sent = mine2 ? await waitWord(p2, LINE3, 'Sent', 90_000) : ''
      const lines = mine2 ? await receiptLines(p2) : [], lay = mine2 ? await layout(p2, '[data-audit="save-strip"]', '[data-audit="take-back"]', '[data-audit="receipt-balance"], [data-audit="receipt-line"], [data-save-word]') : null
      const want = [`5 head from ${NORTH} to ${SOUTH}.`, `222 left in ${NORTH}. ${SOUTH} is now 35.`]
      if (mine2) await p2.waitForTimeout(4_000)   // the page reads the ranch again after a send
      const hN = mine2 ? await cardHead(p2, north) : '', hS = mine2 ? await cardHead(p2, south) : ''
      const onPage = mine2 ? await cattle(p2) : false
      const hN2 = mine2 ? await cardHead(p2, north) : '', hS2 = mine2 ? await cardHead(p2, south) : ''
      record('72 (i): with signal it is "Sent" on its own, once, with its two lines word for word at 390',
        mine2 && sent === 'Sent' && JSON.stringify(lines) === JSON.stringify(want) && laidOut(lay) && await headOf(north) === 222 && await headOf(south) === 35, guard2(`${sent} · painted ${JSON.stringify(lines)} · ${sayLayout(lay)} · on the ranch ${await headOf(north)} / ${await headOf(south)}`))
      record('72 (i): after it is sent both cards still read 222 and 35 — counted once, never twice — and again when the page is opened fresh',
        mine2 && hN === '222' && hS === '35' && onPage && hN2 === '222' && hS2 === '35', guard2(`after the send ${hN} / ${hS} · opened fresh ${hN2} / ${hS2}`))
    }
    // j — the copy
    {
      let copy: OpenedCopy | null = null, why = ''
      if (mine2) {
        const res = await p2.request.get('/api/ranch/copy', { timeout: 60_000 }).catch(() => null)
        if (!res) why = 'the copy route did not answer'
        else if (res.status() !== 200) why = `the copy route answered ${res.status()}`
        else { const opened = openCopy(new Uint8Array(await res.body())); if ('error' in opened) why = opened.error; else copy = opened }
      }
      const cant = mine2 ? `no copy to read: ${why}` : guard2('')
      const COLS = ['to_bunch', 'to_bunch_id', 'to_head_before', 'to_head_after']
      const sheets = ['record.csv', 'cattle-moves.csv'].map(n => ({ n, csv: copy?.files.has(n) ? parseCsv(copy.files.get(n)!) : null }))
      const say: string[] = []
      let ok = !!copy
      for (const { n, csv } of sheets) {
        if (!csv) { ok = false; say.push(`${n} MISSING`); continue }
        const cols = COLS.filter(c => csv.header.includes(c)).length
        const out = csv.rows.filter(r => r.kind === 'Paired out' && r.counts === 'yes'), moved = csv.rows.filter(r => r.kind === 'Moved to a bunch')
        const first = out.find(r => r.to_head_after === '227'), m = moved[0]
        const good = cols === 4 && out.length === 2 && !!first && first.bunch === HEAVIES && first.to_bunch === NORTH && first.to_bunch_id === north && first.to_head_before === '215'
          && moved.length === 1 && m.bunch === NORTH && m.to_bunch === SOUTH && m.to_head_before === '30' && m.to_head_after === '35'
          && (n !== 'cattle-moves.csv' || (first.head === '12' && first.head_before === '412' && first.head_after === '400' && m.head === '5' && m.head_before === '227' && m.head_after === '222'))
          && (n !== 'record.csv' || (first.number === '12' && first.unit === 'head' && first.words === LINE1))
        ok = ok && good
        say.push(`${n}: new columns ${cols}/4 · standing "Paired out" ${out.length} · "Moved to a bunch" ${moved.length}${first ? ` · ${first.bunch} → ${first.to_bunch} ${first.to_head_before} → ${first.to_head_after}` : ' · today\'s pair-out NOT FOUND'}`)
      }
      const faults = copy ? copyFaults(copy) : ['no copy']
      const readme = copy?.files.get('README.txt') ?? ''
      const named = ['Paired out', 'Moved to a bunch'].filter(k => readme.includes(k)).length
      record('72 (j): the copy holds the pair-outs and the move in record.csv and cattle-moves.csv, kinds "Paired out" and "Moved to a bunch", with the bunch they left in the columns that were there and the bunch they joined in four new ones',
        mine2 && ok, copy ? say.join(' · ') : cant)
      record('72 (j): README explains each of the four new columns under both files and names both kinds; the README-and-files check still finds nothing wrong',
        mine2 && !!copy && faults.length === 0 && named === 2, copy ? `faults ${faults.length ? faults.slice(0, 3).join('; ') : 'none'} · kinds named in README ${named}/2` : cant)
    }
  } finally {
    await c390.setOffline(false).catch(() => {})
    await c320.close().catch(() => {})
    await c390.close().catch(() => {})
  }
}
