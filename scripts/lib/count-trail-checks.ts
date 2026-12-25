// ─── The count trail and the calf tally — the checks (Block 68) ───────────────
// Fast tier section 30 (ONLY=68), on its own SMOKE-FAST ranch: one owner with a
// name, one pasture, and two bunches of pairs holding 215 — "North pairs" walked
// at 320 and "South pairs" at 390 — each with the summer's three counts already
// on the record (216 on May 1, 215 on May 20, 215 on Jun 3). Two bunches so the
// trail both widths read is the order's own, word for word, and not whatever
// the other width left behind.
//
//   320, North pairs
//     a. the count sheet shows the trail under the number, as painted;
//     b. 212 → "3 short of 215.", the trail, and three choices in order —
//        48 px each, nothing shouted, nothing cut off, no sideways scroll;
//     c. Count again reopens the sheet on the same bunch; 215 → "215. Same as
//        the bunch."; both counts stand and the bunch still holds 215;
//     d. the tally sheet refuses a blank heifer box, then a blank steer box, in
//        words that say what to type — and takes a typed 0;
//     e. Undo on that tally takes it off the record, and the bunch has no
//        "Calves at side" line;
//     f. branding: the receipt's two lines, no choices, head unchanged;
//     g. preconditioning with cows one short: the comparison to branding, then
//        the count's own answer, trail and choices; "Leave it at 215" closes it;
//     h. the bunch's card: head 215, the Calves line, and Counts newest first.
//   390, South pairs
//     i. the trail on the sheet with signal, and again with none;
//     j. a tally recorded with no signal is kept: "Saved" in airplane mode,
//        "Waiting for signal" once a send was tried and failed, then
//        "Sent" with its lines once there is signal — cows left blank, so the
//        answer stands on the bunch's 215 and no choices follow;
//     k. the short receipt, word for word, at 390; "Leave it at 215" closes it
//        and the count stays on the record.
//
// The order's words are written out here and never imported from the app. The
// days ("Jun 3") are worked out here too: the most recent May 1, May 20 and
// Jun 3 that are already past, with the year only when it is not this one.

import type { Browser, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { madeRanch } from './ranch-sweep'

export const COUNTS_EMAIL = 'smoke-fast-counts@dryline.farm'

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
}

const TZ = 'America/Denver'
const yearOf = (d: Date) => Number(d.toLocaleDateString('en-US', { timeZone: TZ, year: 'numeric' }))
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-US', { timeZone: TZ, month: 'short', day: 'numeric', ...(yearOf(new Date(iso)) === yearOf(new Date()) ? {} : { year: 'numeric' }) })

export async function countTrailChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const RANCH = `${PREFIX} counts ranch`
  const OWNER = `${PREFIX} Haley`
  const PLACE = `${PREFIX} north pasture`
  const NORTH = `${PREFIX} North pairs`, SOUTH = `${PREFIX} South pairs`
  const newCtx = (width: number) => browser.newContext({ baseURL: BASE, viewport: { width, height: 780 }, locale: 'en-US', timezoneId: TZ, serviceWorkers: 'block', hasTouch: true, isMobile: true, extraHTTPHeaders: HDR })
  const c320 = await newCtx(320), c390 = await newCtx(390)
  try {
    // ── the fixture ──
    const errs: string[] = []
    const step = async (what: string, p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) errs.push(`${what}: ${error.message}`) }
    const uid = (await admin.auth.admin.createUser({ email: COUNTS_EMAIL, email_confirm: true, user_metadata: { smoke: true } })).data?.user?.id ?? ''
    if (!uid) errs.push('the owner could not be made')
    // The summer's counts: the most recent May 1, May 20 and Jun 3 already past, noon on the ranch.
    const now = new Date()
    const seedYear = now.getTime() > Date.parse(`${yearOf(now)}-06-04T12:00:00Z`) ? yearOf(now) : yearOf(now) - 1
    const noon = (md: string) => `${seedYear}-${md}T18:00:00.000Z`
    const D1 = noon('05-01'), D2 = noon('05-20'), D3 = noon('06-03')
    const TODAY = dayOf(now.toISOString())
    const TRAIL = `Last counts: 215 on ${dayOf(D3)} · 215 on ${dayOf(D2)} · 216 on ${dayOf(D1)}`
    let ranch = ''
    const north = randomUUID(), south = randomUUID()
    if (uid) {
      await step('profile', admin.from('profiles').upsert({ id: uid, email: COUNTS_EMAIL, display_name: OWNER, home_county_fips: '30069' }))
      const { data: r, error } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
      if (error) errs.push(`ranch: ${error.message}`)
      ranch = (r as { id: string } | null)?.id ?? ''
      madeRanch(ranch)
    }
    if (ranch) {
      await step('owner', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
      const { data: place, error: pErr } = await admin.from('places').insert({ user_id: uid, ranch_id: ranch, name: PLACE, kind: 'pasture' }).select('id').single()
      if (pErr) errs.push(`place: ${pErr.message}`)
      const placeId = (place as { id: string } | null)?.id ?? null
      const ev = (type: string, ts: string, payload: Record<string, unknown>) => ({ id: randomUUID(), user_id: uid, ranch_id: ranch, device_id: null, type, ts, schema_version: 1, payload: { source: 'manual', schema_version: 1, ...payload } })
      for (const [id, name] of [[north, NORTH], [south, SOUTH]] as const) {
        await step(`bunch ${name}`, admin.from('herd_lots').insert({ id, ranch_id: ranch, class: 'pairs', name, head_count: 215, avg_weight: null, weight_unit: 'lb', place_id: placeId, created_by: uid, updated_by: uid }))
        // Every bunch needs its anchor, a hand-inserted one too.
        await step(`head ${name}`, admin.from('events').insert(ev('head_count_set', new Date(Date.parse(D1) - 86_400_000).toISOString(), { lot_id: id, reason: 'created', head_after: 215, head_before: null })))
        for (const [ts, n] of [[D1, 216], [D2, 215], [D3, 215]] as const) await step(`count ${n} ${name}`, admin.from('events').insert(ev('cattle_counted', ts, { herd_lot_id: id, place_id: placeId, counted: n, expected: 215 })))
      }
    }
    const seedErr = errs.join(' · ')

    // ── readers ──
    const headOf = async (id: string) => ((await admin.from('herd_lots').select('head_count').eq('id', id).maybeSingle()).data as { head_count?: number } | null)?.head_count ?? null
    const standing = async (lot: string, type: string, sinceMs: number) => {
      const { data } = await admin.from('events').select('id, payload, ts').eq('ranch_id', ranch).eq('type', type).eq('payload->>herd_lot_id', lot).is('deleted_at', null).is('superseded_by', null).gte('ts', new Date(sinceMs).toISOString()).order('ts')
      return (data ?? []) as { id: string; payload: Record<string, unknown> }[]
    }
    const t0 = Date.now() - 60_000
    const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
    const painted = async (pg: Page, sel: string) => { const l = pg.locator(sel).locator('visible=true').first(); return (await l.count()) ? clean(await l.innerText().catch(() => '')) : '' }
    const strip = (pg: Page) => pg.locator('[data-audit="save-strip"]').locator('visible=true').first()
    /** Waits for the strip about one record to say one save word. Returns the word it ended on. */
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
    const choices = async (pg: Page) => (await strip(pg).locator('[data-audit="follow-up"] button').allInnerTexts().catch(() => [] as string[])).map(clean)
    /** How the strip is laid out: every choice 48 px, nothing shouted or cut off, the page not scrolling sideways. */
    const layout = (pg: Page) => pg.evaluate(`(function(){
      var strips = Array.prototype.slice.call(document.querySelectorAll('[data-audit="save-strip"]')).filter(function(e){ return e.getClientRects().length > 0 });
      var s = strips[0]; if (!s) return null;
      var bs = Array.prototype.slice.call(s.querySelectorAll('[data-audit="follow-up"] button, [data-audit="take-back"]'));
      var ls = Array.prototype.slice.call(s.querySelectorAll('[data-audit="receipt-balance"], [data-audit="receipt-line"], [data-save-word]'));
      var all = bs.concat(ls);
      return {
        low: bs.filter(function(b){ return b.getBoundingClientRect().height < 47.5 }).length,
        shout: all.filter(function(e){ return getComputedStyle(e).textTransform !== 'none' }).length,
        cut: all.filter(function(e){ return e.scrollWidth > e.clientWidth + 1 }).length,
        out: all.filter(function(e){ var r = e.getBoundingClientRect(); return r.right > window.innerWidth + 0.5 || r.left < -0.5 }).length,
        over: document.documentElement.scrollWidth - window.innerWidth
      };
    })()`).catch(() => null) as Promise<{ low: number; shout: number; cut: number; out: number; over: number } | null>
    const laidOut = (l: Awaited<ReturnType<typeof layout>>) => !!l && l.low === 0 && l.shout === 0 && l.cut === 0 && l.out === 0 && l.over <= 0
    const sayLayout = (l: Awaited<ReturnType<typeof layout>>) => l ? `under 48 px ${l.low} · shouted ${l.shout} · cut off ${l.cut} · off the screen ${l.out} · sideways ${l.over}` : 'no strip on screen'

    const signIn = async (pg: Page) => {
      const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: COUNTS_EMAIL })
      await pg.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/ranch/cattle`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      return cattle(pg)
    }
    /** The bunches page, and proof it is this ranch's: both bunches by name. */
    const cattle = async (pg: Page) => {
      await pg.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await pg.locator('[data-audit="lot-row"]').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
      const names = clean((await pg.locator('[data-audit="lot-row"]').allInnerTexts().catch(() => [] as string[])).join(' | '))
      return names.includes(NORTH) && names.includes(SOUTH)
    }
    const openCount = async (pg: Page, lot: string) => {
      await pg.locator('[data-audit="record-button"], [data-audit="record-fab"]').locator('visible=true').first().click({ timeout: 15_000 }).catch(() => {})
      await pg.locator('[data-audit="tile-cattle_counted"]').first().click({ timeout: 15_000 }).catch(() => {})
      await pg.locator(`[data-audit="count-bunch-option"][data-lot="${lot}"]`).first().click({ timeout: 20_000 }).catch(() => {})
      await pg.locator('[data-audit="count-trail"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
    }
    const typeCount = async (pg: Page, n: number) => {
      await pg.getByLabel('Counted', { exact: true }).first().fill(String(n), { timeout: 10_000 }).catch(() => {})
      const preview = await painted(pg, '[data-audit="count-preview"]')
      await pg.locator('[data-audit="record-save"]').first().click({ timeout: 10_000 }).catch(() => {})
      return preview
    }
    const save = (pg: Page) => pg.locator('[data-audit="record-save"]').first().click({ timeout: 10_000 }).catch(() => {})
    const toTally = async (pg: Page, lot: string, working: string) => {
      await openCount(pg, lot)
      await pg.locator('[data-audit="count-calves"]').first().click({ timeout: 10_000 }).catch(() => {})
      await pg.locator(`[data-audit="tally-working-${working}"]`).first().click({ timeout: 10_000 }).catch(() => {})
    }
    const keys = (pg: Page, box: 'cows' | 'heifers' | 'steers', v: string) => pg.locator(`[data-audit="tally-${box}"]`).first().fill(v, { timeout: 10_000 }).catch(() => {})

    // ═══ 320 — North pairs ═══
    const pg = await c320.newPage()
    const mine = (await signIn(pg)) && !seedErr && !!ranch
    const notMine = `could not confirm the ranch or its fixture (${seedErr ? `fixture: ${seedErr.slice(0, 200)}` : 'the bunches page does not name both bunches'}) — nothing read`
    const guard = <T,>(ok: boolean, detail: T) => (mine ? detail : notMine) as string | T

    // a — the trail on the sheet
    if (mine) await openCount(pg, north)
    {
      const trail = mine ? await painted(pg, '[data-audit="count-trail"]') : ''
      record('68 (a): at 320 the count sheet, once the bunch is picked, shows its last three counts on one line under the number, newest first, as painted', mine && trail === TRAIL, guard(true, `"${trail}" · want "${TRAIL}"`))
    }
    // b — the short receipt
    {
      const preview = mine ? await typeCount(pg, 212) : ''
      const word = mine ? await waitWord(pg, 'Counted 212 head', 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : [], offered = mine ? await choices(pg) : [], lay = mine ? await layout(pg) : null
      const whole = mine ? clean(await strip(pg).innerText().catch(() => '')) : ''
      const banned = ['error', 'wrong', 'missing', 'lost'].filter(w => new RegExp(`\\b${w}\\b`, 'i').test(whole))
      record('68 (b): at 320 a count of 212 against 215 — the sheet previews "3 short of 215."; the receipt reads "3 short of 215." and the trail, word for word',
        mine && preview === '3 short of 215.' && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(['3 short of 215.', TRAIL]) && banned.length === 0,
        guard(true, `preview "${preview}" · ${word} · painted ${JSON.stringify(lines)}${banned.length ? ` · SAYS ${banned.join(', ')}` : ''}`))
      record('68 (b): … then three choices in order — Count again, Change bunch to 212, Leave it at 215 — 48 px each, nothing shouted or cut off, no sideways scroll',
        mine && JSON.stringify(offered) === JSON.stringify(['Count again', 'Change bunch to 212', 'Leave it at 215']) && laidOut(lay), guard(true, `${JSON.stringify(offered)} · ${sayLayout(lay)}`))
    }
    // c — count again
    {
      if (mine) await strip(pg).locator('[data-audit="follow-up-again"]').first().click({ timeout: 10_000 }).catch(() => {})
      if (mine) await pg.locator('[data-audit="record-sheet"]').first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
      // The trail is only painted against a chosen bunch, once the bunches have loaded: reading it IS the proof the
      // sheet came back on the same one — and it now leads with the count just made. (The first run typed before the
      // bunches had loaded and read an empty preview: the check's own haste, not the sheet's.)
      if (mine) await pg.locator('[data-audit="count-trail"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
      const reopened = mine ? await painted(pg, '[data-audit="count-trail"]') : ''
      const preview = mine ? await typeCount(pg, 215) : ''
      const word = mine ? await waitWord(pg, 'Counted 215 head', 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : [], offered = mine ? await choices(pg) : []
      const counts = mine ? await standing(north, 'cattle_counted', t0) : []
      const head = mine ? await headOf(north) : null
      record('68 (c): Count again reopens the sheet on the same bunch; 215 reads "215. Same as the bunch." with no trail and no choices — and both counts stay on the record, the bunch still at 215',
        mine && reopened === `Last counts: 212 on ${TODAY} · 215 on ${dayOf(D3)} · 215 on ${dayOf(D2)}` && preview === '215. Same as the bunch.' && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(['215. Same as the bunch.']) && offered.length === 0
          && counts.length === 2 && counts[0].payload.counted === 212 && counts[1].payload.counted === 215 && head === 215,
        guard(true, `reopened on "${reopened}" · preview "${preview}" · ${word} · painted ${JSON.stringify(lines)} · choices ${offered.length} · standing counts today [${counts.map(c => c.payload.counted).join(', ')}] · head ${head}`))
    }
    // d — a blank is not a zero
    {
      if (mine) { await toTally(pg, north, 'branding'); await save(pg) }
      const noHeifers = mine ? await painted(pg, '[data-audit="record-error"]') : ''
      if (mine) { await keys(pg, 'heifers', '104'); await save(pg) }
      const noSteers = mine ? await painted(pg, '[data-audit="record-error"]') : ''
      const before = mine ? (await standing(north, 'calves_counted', t0)).length : -1
      if (mine) { await keys(pg, 'steers', '0'); await save(pg) }
      const word = mine ? await waitWord(pg, '104 calves (104 heifers, 0 steers)', 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : []
      const made = mine ? await standing(north, 'calves_counted', t0) : []
      record('68 (d): the tally sheet refuses a blank heifer box, then a blank steer box, each in words that say what to type — nothing recorded — and takes a typed 0',
        mine && noHeifers === 'Type the heifer calves. Type 0 if there were none.' && noSteers === 'Type the steer calves. Type 0 if there were none.' && before === 0
          && word === 'Sent' && lines[0] === '104 calves: 104 heifers, 0 steers.' && made.length === 1 && made[0].payload.steer_calves === 0 && made[0].payload.heifer_calves === 104,
        guard(true, `"${noHeifers}" · "${noSteers}" · tallies before the 0: ${before} · ${word} · "${lines[0] ?? ''}" · on record ${made.length}`))

      // e — Undo
      const undo = strip(pg).locator('[data-audit="take-back"]').first()
      const undoWords = mine ? clean(await undo.innerText().catch(() => '')) : ''
      if (mine) await undo.click({ timeout: 10_000 }).catch(() => {})
      let left = made.length
      for (let i = 0; mine && i < 40 && left > 0; i++) { await pg.waitForTimeout(500); left = (await standing(north, 'calves_counted', t0)).length }
      const { data: trashed } = made[0] ? await admin.from('events').select('deleted_at').eq('id', made[0].id).maybeSingle() : { data: null }
      const inTrash = !!(trashed as { deleted_at?: string | null } | null)?.deleted_at
      const onPage = mine ? await cattle(pg) : false
      const card = pg.locator('[data-audit="lot-row"]').filter({ hasText: NORTH }).first()
      const calfLines = mine ? await card.locator('[data-audit="lot-calves"]').count() : -1
      const cardText = mine ? clean(await card.innerText().catch(() => '')) : ''
      record('68 (e): Undo on a tally takes it off the record (to the trash, not gone), and the bunch has no "Calves at side" line — never "0 calves"',
        mine && undoWords === 'Undo this' && left === 0 && inTrash && onPage && calfLines === 0 && !/Calves at side|0 calves/.test(cardText),
        guard(true, `[${undoWords}] · standing tallies ${left} · in the trash ${inTrash ? 'yes' : 'NO'} · "Calves at side" lines ${calfLines}`))
    }
    // f — branding
    {
      if (mine) { await toTally(pg, north, 'branding'); await keys(pg, 'cows', '215'); await keys(pg, 'heifers', '104'); await keys(pg, 'steers', '108'); await save(pg) }
      const word = mine ? await waitWord(pg, '212 calves (104 heifers, 108 steers)', 'Sent') : ''   // by its numbers: the undone tally was a branding too
      const lines = mine ? await receiptLines(pg) : [], offered = mine ? await choices(pg) : [], lay = mine ? await layout(pg) : null
      const head = mine ? await headOf(north) : null
      record('68 (f): at 320 a branding tally — "212 calves: 104 heifers, 108 steers." and "On 215 cows. 3 cows without a calf at side.", word for word — no choices, the bunch still at 215',
        mine && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(['212 calves: 104 heifers, 108 steers.', 'On 215 cows. 3 cows without a calf at side.']) && offered.length === 0 && laidOut(lay) && head === 215,
        guard(true, `${word} · painted ${JSON.stringify(lines)} · choices ${offered.length} · ${sayLayout(lay)} · head ${head}`))
    }
    // g — preconditioning, cows one short
    {
      if (mine) { await toTally(pg, north, 'preconditioning'); await keys(pg, 'cows', '214'); await keys(pg, 'heifers', '103'); await keys(pg, 'steers', '106'); await save(pg) }
      const word = mine ? await waitWord(pg, 'Calves counted · Preconditioning', 'Sent') : ''
      const lines = mine ? await receiptLines(pg) : [], offered = mine ? await choices(pg) : [], lay = mine ? await layout(pg) : null
      const want = ['209 calves: 103 heifers, 106 steers.', 'On 214 cows. 5 cows without a calf at side.', 'Branding was 212. 3 fewer since branding.', '1 short of 215.', `Last counts: 215 on ${TODAY} · 215 on ${TODAY} · 212 on ${TODAY}`]
      record('68 (g): a later tally the same year — its two lines, "Branding was 212. 3 fewer since branding.", then "1 short of 215." with the trail and the three choices',
        mine && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(want) && JSON.stringify(offered) === JSON.stringify(['Count again', 'Change bunch to 214', 'Leave it at 215']) && laidOut(lay),
        guard(true, `${word} · painted ${JSON.stringify(lines)} · ${JSON.stringify(offered)} · ${sayLayout(lay)}`))
      if (mine) await strip(pg).locator('[data-audit="follow-up-leave"]').first().click({ timeout: 10_000 }).catch(() => {})
      if (mine) await pg.waitForTimeout(800)
      const still = mine ? await pg.locator('[data-audit="follow-up"]').locator('visible=true').count() : -1
      const head = mine ? await headOf(north) : null
      const { count: sets } = await admin.from('events').select('id', { count: 'exact', head: true }).eq('type', 'head_count_set').eq('payload->>lot_id', north)
      record('68 (g): "Leave it at 215" closes the receipt, and after two counts and three tallies the bunch holds 215 — nothing but its own making ever set it',
        mine && still === 0 && head === 215 && (sets ?? 0) === 1, guard(true, `choices left on screen ${still} · head ${head} · head_count_set rows ${sets ?? 0}`))
    }
    // h — the bunch's card
    {
      const onPage = mine ? await cattle(pg) : false
      const card = pg.locator('[data-audit="lot-row"]').filter({ hasText: NORTH }).first()
      const calves = mine ? clean(await card.locator('[data-audit="lot-calves"]').first().innerText().catch(() => '')) : ''
      const headPainted = mine ? clean(await card.locator('[data-audit="lot-head"]').first().innerText().catch(() => '')) : ''
      const closed = mine ? await card.locator('[data-audit="lot-count-row"]').count() : -1
      if (mine) await card.locator('[data-audit="lot-counts-toggle"]').first().click({ timeout: 10_000 }).catch(() => {})
      const rows = mine ? (await card.locator('[data-audit="lot-count-row"]').allInnerTexts().catch(() => [] as string[])).map(clean) : []
      const over = mine ? await pg.evaluate('document.documentElement.scrollWidth - window.innerWidth').catch(() => 99) as number : 99
      const wantCalves = `Calves at side: 209 (103 heifers, 106 steers), from preconditioning on ${TODAY}.`
      const wantFirst = `${TODAY} · Preconditioning · 209 calves (103 heifers, 106 steers) on 214 cows · ${OWNER}`
      const wantShort = `${TODAY} · 212 counted · 3 short of 215 · ${OWNER}`   // the place follows only when the count carried one
      const wantLast = `${dayOf(D1)} · 216 counted · 1 over 215 · ${OWNER} · ${PLACE}`
      record('68 (h): the bunch\'s card at 320 — still 215 head, and "Calves at side: 209 (103 heifers, 106 steers), from preconditioning on <today>." from the latest tally only',
        mine && onPage && calves === wantCalves && /\b215\b/.test(headPainted), guard(true, `"${calves}" · head painted "${headPainted}"`))
      record('68 (h): Counts is closed until tapped; opened, it is every standing count and tally of that bunch, newest first, each row date · what · short or over · who · where — the undone tally not among them',
        mine && closed === 0 && rows.length === 7 && rows[0].startsWith(wantFirst) && rows.some(r => r.startsWith(wantShort)) && rows[6] === wantLast && !rows.some(r => /0 steers/.test(r)) && over <= 0,
        guard(true, `closed ${closed} · rows ${rows.length} · first "${rows[0] ?? ''}" · short ${rows.some(r => r.startsWith(wantShort)) ? 'there' : `NOT THERE (${rows.find(r => /212 counted/.test(r)) ?? 'no such row'})`} · last "${rows[6] ?? ''}" · sideways ${over}`))
    }
    await pg.close().catch(() => {})

    // ═══ 390 — South pairs ═══
    const p2 = await c390.newPage()
    const mine2 = mine && await signIn(p2)
    const guard2 = (detail: string) => (mine2 ? detail : mine ? 'the 390 phone could not confirm the ranch — nothing read' : notMine)
    // i — the trail, with signal and with none
    {
      if (mine2) await openCount(p2, south)
      const withSignal = mine2 ? await painted(p2, '[data-audit="count-trail"]') : ''
      if (mine2) await p2.locator('[data-audit="record-cancel"]').locator('visible=true').first().click({ timeout: 10_000 }).catch(() => {})
      if (mine2) await p2.locator('[data-audit="record-sheet"]').first().waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => {})
      const kept = mine2 ? await p2.evaluate(`(function(){ try { var k = JSON.parse(localStorage.getItem('dryline_counts_v1') || 'null'); return k && k.counts && k.counts[${JSON.stringify(south)}] ? k.counts[${JSON.stringify(south)}].length : 0 } catch (e) { return -1 } })()`).catch(() => -1) as number : -1
      if (mine2) { await c390.setOffline(true); await openCount(p2, south) }
      const without = mine2 ? await painted(p2, '[data-audit="count-trail"]') : ''
      record('68 (i): at 390 the trail is on the count sheet word for word — and again with no signal, read from what the phone already holds',
        mine2 && withSignal === TRAIL && without === TRAIL && kept === 3, guard2(`with signal "${withSignal}" · no signal "${without}" · counts the phone holds for this bunch ${kept}`))
    }
    // j — a tally with no signal
    {
      if (mine2) {
        await p2.locator('[data-audit="count-calves"]').first().click({ timeout: 10_000 }).catch(() => {})
        await p2.locator('[data-audit="tally-working-other"]').first().click({ timeout: 10_000 }).catch(() => {})
        await keys(p2, 'heifers', '104'); await keys(p2, 'steers', '108'); await save(p2)
      }
      // Two kinds of no signal, and the outbox (untouched by this block) has a word for each. A phone that KNOWS it
      // has none (airplane mode) keeps the record and says "Saved" — it has not tried, the standing rule the Block 14
      // and 15 checks pin. A phone that thinks it has a bar and cannot get through has tried, and says "Waiting for
      // signal". Both are read here, in that order, on the one tally.
      const dark = mine2 ? await waitWord(p2, 'Calves counted · Other', 'Saved', 15_000) : ''
      const abort = (r: { abort: () => Promise<void> }) => r.abort()
      if (mine2) { await c390.route('**/api/log', abort); await c390.setOffline(false) }
      const waiting = mine2 ? await waitWord(p2, 'Calves counted · Other', 'Waiting for signal', 45_000) : ''
      const notYet = mine2 ? (await standing(south, 'calves_counted', t0)).length : -1
      if (mine2) await c390.unroute('**/api/log', abort)
      const sent = mine2 ? await waitWord(p2, 'Calves counted · Other', 'Sent', 90_000) : ''
      const lines = mine2 ? await receiptLines(p2) : [], offered = mine2 ? await choices(p2) : [], lay = mine2 ? await layout(p2) : null
      const made = mine2 ? await standing(south, 'calves_counted', t0) : []
      const head = mine2 ? await headOf(south) : null
      record('68 (j): a tally recorded with no signal is kept — "Saved" while the phone knows it has none, "Waiting for signal" once it has tried and could not get through, nothing on the ranch — then "Sent" on its own, once',
        mine2 && dark === 'Saved' && waiting === 'Waiting for signal' && notYet === 0 && sent === 'Sent' && made.length === 1, guard2(`airplane mode "${dark}" · a bar that carries nothing "${waiting}" · on the ranch before signal ${notYet} · then "${sent}" · on the ranch ${made.length}`))
      record('68 (j): cows left blank — the receipt at 390 reads "212 calves: 104 heifers, 108 steers." and "On 215 cows. 3 cows without a calf at side."; no short-or-over answer, no choices, head unchanged',
        mine2 && JSON.stringify(lines) === JSON.stringify(['212 calves: 104 heifers, 108 steers.', 'On 215 cows. 3 cows without a calf at side.']) && offered.length === 0 && laidOut(lay) && made[0]?.payload.cows === null && head === 215,
        guard2(`painted ${JSON.stringify(lines)} · choices ${offered.length} · cows on record ${JSON.stringify(made[0]?.payload.cows)} · ${sayLayout(lay)} · head ${head}`))
    }
    // k — the short receipt at 390, and Leave it
    {
      if (mine2) await openCount(p2, south)
      const trail = mine2 ? await painted(p2, '[data-audit="count-trail"]') : ''
      const preview = mine2 ? await typeCount(p2, 212) : ''
      const word = mine2 ? await waitWord(p2, 'Counted 212 head', 'Sent') : ''
      const lines = mine2 ? await receiptLines(p2) : [], offered = mine2 ? await choices(p2) : [], lay = mine2 ? await layout(p2) : null
      record('68 (k): at 390 the short receipt — "3 short of 215.", the trail (a tally with no cows counted added nothing to it), and the three choices in order',
        mine2 && trail === TRAIL && preview === '3 short of 215.' && word === 'Sent' && JSON.stringify(lines) === JSON.stringify(['3 short of 215.', TRAIL]) && JSON.stringify(offered) === JSON.stringify(['Count again', 'Change bunch to 212', 'Leave it at 215']) && laidOut(lay),
        guard2(`sheet "${trail}" · preview "${preview}" · ${word} · painted ${JSON.stringify(lines)} · ${JSON.stringify(offered)} · ${sayLayout(lay)}`))
      if (mine2) await strip(p2).locator('[data-audit="follow-up-leave"]').first().click({ timeout: 10_000 }).catch(() => {})
      if (mine2) await p2.waitForTimeout(800)
      const still = mine2 ? await p2.locator('[data-audit="follow-up"]').locator('visible=true').count() : -1
      const counts = mine2 ? await standing(south, 'cattle_counted', t0) : []
      const head = mine2 ? await headOf(south) : null
      if (mine2) await openCount(p2, south)
      const after = mine2 ? await painted(p2, '[data-audit="count-trail"]') : ''
      record('68 (k): "Leave it at 215" closes the receipt; the count stays on the record, the bunch stays at 215, and the next sheet\'s trail leads with it',
        mine2 && still === 0 && counts.length === 1 && counts[0].payload.counted === 212 && head === 215 && after === `Last counts: 212 on ${TODAY} · 215 on ${dayOf(D3)} · 215 on ${dayOf(D2)}`,
        guard2(`choices left on screen ${still} · standing counts today [${counts.map(c => c.payload.counted).join(', ')}] · head ${head} · next trail "${after}"`))
    }
  } finally {
    await c390.setOffline(false).catch(() => {})
    await c320.close().catch(() => {})
    await c390.close().catch(() => {})
  }
}
