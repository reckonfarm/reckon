// ─── The fast tier — the screens almost every change touches ─────────────────
//
//   BASE=https://<preview>.vercel.app npx tsx scripts/smoke-fast.ts
//
// About a minute. It is NOT a small daily loop: it does not try to cover the
// ranch, and passing it means only that nothing obvious is broken on the
// surfaces a UI change lands on. The full daily loop still runs once before a
// merge and is the thing that decides green.
//
// What is in it, and why each earns its second:
//   1. SIGN-IN STICKS. Every other check is worthless if this is wrong, and a
//      cold preview failing here has eaten whole runs.
//   2. EVERY SCREEN PAINTS. Each surface answers and shows its own landmark —
//      not a 200, which a Vercel error page also returns.
//   3. A RECORD SAVES AND SENDS. One feeding, all the way to Sent.
//   4. THE SAVE WORDS ARE THE FOUR, UNTRANSFORMED, wherever they are painted.
//      A CSS transform once turned Sent into SENT and hid a landed record.
//   5. THE HOLD MENU OFFERS NOTHING DEAD. Open came off; Fix and Split stay.
//   6. AN UNDO IS REACHABLE. Delete a bunch and check that the thing the
//      browser would hand the tap to is the Undo button, not a floating pill.
//   7. THE MANIFEST IS WHOLE and /start lands by session (Block 48).
//   8. THE INSTALL ASK waits for a second day and never shows in the
//      installed app (Block 48, R3).
//   9. INSIDE FACEBOOK the ask says open Safari, with a Copy link (Block 48).
//  10. SIGNED OUT, EVERY PRIVATE SCREEN IS THE EXAMPLE RANCH: a 200, the
//      example banner, and not one request for a ranch table on the network
//      log (Block 49, R2). Settings open the sign-in sheet instead.
//  11. SIGNED OUT, RECORD IS THE SIGN-IN SHEET and the outbox stays empty (R1).
//  12. SIGNED IN, NOTHING OF THE EXAMPLE SHOWS on Today, Ranch or Markets.
//  13. SIGNED OUT, MARKETS AND WEATHER ARE REAL PAGES at 320 and 390, on the
//      county the phone remembers, with the one teaser where the ranch would be.
//  14. THE RECORD FEED SHORTCUT OPENS THE FEED SHEET (?record=hay_fed).
//  15. THE MORNING PAGE IS THE FRONT DOOR (Block 51): a fresh signed-out phone
//      on /start sees a temperature and a cattle price with no tap, never
//      "Select a county to begin"; / is the same page and /pilot says what
//      the record is with one Try it button (Block 53); no sideways scroll at 320 and 390; the whole response in under
//      0.9 s (51b: the public reads are held per county).
//  16. SIGNED IN, YOUR PLACE IS FIRST ON TODAY and shows bales on hand — read
//      on the Test Ranch, which has a count behind it. Read-only.
//  17. SIGNED IN, THE HEADLINES ARE ON TODAY ONCE (Block 51b) — the News
//      section, and no second Headlines card under it.
//  18. TODAY IS FIVE THINGS AND NOTHING IS WALLED OFF (Block 52). As the Test
//      Ranch's owner, read-only: Today carries none of the cards that left it
//      and at most one money line; at 390 the place, the weather and the first
//      cattle row are within one screen of scrolling; and every section that
//      left is reached from the Ranch or Weather tab in two taps or fewer and
//      paints content there. What the Test Ranch cannot show is named a GAP.
//  19. A BOX KEEPS WHAT YOU TYPE, TODAY SAYS WHO FED, ONE SAVE IS ONE STRIP
//      (Block 59). Real key events, one at a time — never fill, which sets the
//      value whole and cannot see a field lose focus after its first key.
//  20. THE SMALL LABEL IS THE ROW'S OWN (Block 60): "Fed today" over a feeding
//      from today, "Repeat last feeding" over one from an earlier day. And the
//      morning cattle card says the sale's day and its age on the barn's line
//      at 320 and 390; nine days on, "No sale reported since <day>."
//  21. FROM A TEXTED LINK TO A FEEDING LOGGED (Block 62): inside another app's
//      browser the invite says open Safari first; after joining on a phone,
//      three steps on one screen instead of /home, which count as the install
//      ask; the installed app's sign-in explains itself and offers the code
//      first; a new hand's Today has one line until his first record; the
//      People card can text the link. A real iPhone keeping its sign-in when
//      the app goes on the home screen is NOT checkable here — PK's test.
//  22. ANY UNDO OWNS THE BOTTOM OF THE SCREEN, a receipt's too: with a record
//      that couldn't send on the phone (then one only waiting), a split's Undo
//      is whole and its own for ten seconds at 390 and 320, the tap takes the
//      split back, and the line that stood down shows again after.
//  23. THE DROUGHT PROGRAM READS RIGHT ON JANUARY 1 (Block 61): Programs for
//      Petroleum County names the loss year it is about and puts the
//      not-confirmed line beside every dollar at 320 and 390; with the day
//      pushed to Jan 2, 2027 it is still 2026, due March 1, 2027, with no 2027
//      dollars; pushed to Mar 2, 2027, 2026 reads closed.
//  24. SMALL FIXES (Block 74): three gauges at 0.30 are never 0.90 — one gauge is
//      named against the normal and the other two stand beside it; a ranch with
//      its own spot far from the county centre reads that point's forecast and
//      says "For your ranch", signed out the county's; Programs for Petroleum
//      County never says "You're triggered", "signup is open now" or "Don't
//      wait" and carries the due date lfpYears() holds; setup starts on the
//      county picked on the front page; a bunch says what $1 per cwt is worth
//      on it and the row it was priced from; no sideways scroll at 320 or 390.
//  25. THE USUAL (Block 66), on its own ranch: 700 counted twenty days ago and 7
//      a day set that day, nothing since. The hay number has stopped fourteen
//      days on and says so, with no run-out date; Still right fills the gap.
//      Then the row — bales · bunch / The usual / Fed · Changed · Skipped — above
//      weather, cattle and news at 320 and 390 with no repeat row beside it;
//      Skipped and its ten-second Undo on the strip; Changed opens "Total fed
//      today" and the receipt offers Just today and Make this the usual; the hay
//      page's three lines and its one-line equation; a changed head asks once
//      and moves nothing; the form sets a new amount starting today.
//  26. EVERY MAP SOURCE IS ONE WE MAY CHARGE ON (Block 63): the county map on
//      Weather and the ranch map on Ranch › Ground each PAINT a tile from
//      Esri's keyed hosts (the ranch map both ways, satellite then street), and
//      across those walks the browser asks nothing of tile.openstreetmap.org,
//      rainviewer.com or icons.duckduckgo.com — read off the requests made.
//  27. THE FIRST MINUTE (Block 67): /runout, signed out, at 320 and 390 — the
//      answer is the exact day worked from the phone's own day, typing sends no
//      request carrying the numbers, the share is the blank link; a new account
//      from "Save this to my ranch" lands on the hay page with a count of 679, a
//      usual of 7 and the same run-out date; signing in to the Test Ranch with
//      numbers kept writes nothing and says so. (scripts/lib/first-minute-checks.ts;
//      ONLY=67 runs sign-in and this section alone.)
//  28. "YOU ASKED FOR THIS. IT'S IN." (Block 56C), on its own ranch: PK's note
//      and the sender's own words, cut at 80, read exactly as written at 320 and
//      390 above the feeding rows; only the older of two shows; water and the
//      first feeding row stay on the first screen at 320; Got it takes it away
//      for good, with signal or without; a thumb has no "You wrote" line; signed
//      out, nothing. (scripts/lib/shipped-checks.ts; ONLY=56C.)
//  29. A copy of your records (Block 71): on its own SMOKE-FAST ranch the owner's
//      row at 320, the zip it downloads read file by file against README, the
//      corrected and deleted records marked, rain unsummed, no "@"; the wait
//      line, the no-signal line, and the hand's row with no button.
//      (scripts/lib/ranch-copy-checks.ts; ONLY=71.)
//  30  the count trail and the calf tally (Block 68): on its own ranch, two
//      bunches of pairs holding 215 with the summer's three counts — the trail
//      on the sheet and on a short receipt, word for word at 320 and 390; the
//      three choices in order; Count again leaves two counts; the tally sheet
//      refuses a blank and takes a typed 0; the tally's receipt; Undo; the
//      bunch's Calves line and Counts; no signal — the trail still shows and a
//      tally says "Waiting for signal". The head never moves.
//      (scripts/lib/count-trail-checks.ts; ONLY=68.)
//  31  calving — pair out, and what is left (Block 72): on its own ranch,
//      Heavies (Cows) with one pair-out standing, two bunches of pairs and
//      yearlings — the sheet's "400 left in Heavies." as typed and its refusal
//      at 320; the receipt's three lines; the bunch picked last time picked
//      already; Undo puts both bunches back; the card's Calving line and
//      Today's row; a plain move saved with no signal, both cards showing the
//      new numbers; the copy's new rows and columns.
//      (scripts/lib/pair-out-checks.ts; ONLY=72.)
//  32  nothing covers anything (Block 75): on its own ranch, at 320 and 390,
//      every page and every sheet, menu and pop-up on it — each button and field
//      is the top thing at its centre and corners, an open sheet is in front of
//      everything, nothing under the keyboard, no sideways scroll; no stacking
//      number outside lib/layers.ts; the calving row below the feeding row; the
//      ranch map's colours, Key, names and stack marker. Prints a table.
//      (scripts/lib/layer-sweep-checks.ts; ONLY=75.)
//  33. THE OUTBOX TIMER: a wake never pushes a send back, never early, never
//      twice, no spin without signal. (scripts/lib/outbox-timer-checks.ts;
//      ONLY=outbox.)
//
// Its own account and ranch, swept by scripts/teardown-fixtures.ts like every
// other fixture: smoke-fast@dryline.farm, SMOKE-FAST ranch.

import { chromium, type Page } from 'playwright'
import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { guardWorktree, suiteIdentity } from './lib/suite-guard'
import exampleFixture from '../lib/example-ranch/fixture.json'
import { lfpYears, askFsaWords } from '../lib/lfp-year'
import { fmtDeadlineLong } from '../lib/programDates'
import { FIRST_EMAIL, firstMinuteChecks } from './lib/first-minute-checks'
import { SHIPPED_EMAIL, SHIPPED_MARK, shippedChecks } from './lib/shipped-checks'
import { COPY_EMAIL, COPY_HAND_EMAIL, copyChecks } from './lib/ranch-copy-checks'
import { COUNTS_EMAIL, countTrailChecks } from './lib/count-trail-checks'
import { PAIR_OUT_EMAIL, pairOutChecks } from './lib/pair-out-checks'
import { LAYERS_EMAIL, layerSweepChecks } from './lib/layer-sweep-checks'
import { OUTBOX_EMAIL, outboxTimerChecks } from './lib/outbox-timer-checks'

for (const f of ['.env', '.env.local', 'e2e/.env.e2e']) {
  const p = resolve(process.cwd(), f)
  if (existsSync(p)) for (const l of readFileSync(p, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)
    if (m && process.env[m[1]] == null) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}

guardWorktree('smoke-fast')

const BASE = process.env.BASE ?? 'https://www.dryline.farm'
const BYPASS = BASE.includes('vercel.app') ? process.env.VERCEL_BYPASS : undefined
const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
const EMAIL = 'smoke-fast@dryline.farm'
const HAND_EMAIL = 'smoke-fast-hand@dryline.farm'   // Block 59: the second person, whose feeding the owner reads on Today
const INVITE_EMAIL = 'smoke-fast-invite@dryline.farm'   // Block 62: the invited hand, who signs up through the form
const SETUP_EMAIL = 'smoke-fast-setup@dryline.farm'   // Block 74: signed in with no ranch, to read the setup screen
const USUAL_EMAIL = 'smoke-fast-usual@dryline.farm'   // Block 66: its own ranch, with a count and a usual twenty days old
const PREFIX = 'SMOKE-FAST'
const FOUR = ['Saved', 'Waiting for signal', 'Sent', "Couldn't send"]

const results: { name: string; ok: boolean; detail: string }[] = []
const record = (name: string, ok: boolean, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
}
// Block 64 (PK): a check that cannot run on a BASE is not a failure. Production ignores the clock, the
// hold and the fixtures a check may push (lib/held.ts, lib/weather/check-clock.ts — by design), so the
// checks that need them are named here every run, counted apart from PASS and FAIL. On a preview they
// are real checks and never come through here.
const ON_PRODUCTION = /^https?:\/\/(www\.)?dryline\.farm(\/|$)/.test(BASE)
const namedGaps: { name: string; detail: string }[] = []
const gap = (name: string, detail: string) => {
  namedGaps.push({ name, detail })
  console.log(`GAP   ${name} — ${detail}`)
}
const PUSHED = `${BASE} is production, which ignores what a check pushes (by design) — not run here; a real check on a preview`

let userId = '', ranchId = '', lotId = ''

// What a sweep could not delete, and why, in the database's own words. It ignored every error once, and
// nine empty test ranches stood on production without a word said. The LAST sweep's list is on the summary line.
let leftBehind: string[] = []
const why = (e: { message?: string; code?: string; details?: string | null } | null) => e ? [e.message, e.details, e.code].filter(Boolean).join(' · ') || 'the database gave an error with no words' : 'the database gave no error, and it still stands'

async function sweep(when: string) {
  leftBehind = []
  const { data: users, error: usersErr } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (usersErr) leftBehind.push(`the test accounts and everything they made — the account list could not be read: ${why(usersErr)}`)
  const ids = (users?.users ?? []).filter(u => u.email === EMAIL || u.email === HAND_EMAIL || u.email === INVITE_EMAIL || u.email === SETUP_EMAIL || u.email === USUAL_EMAIL || u.email === FIRST_EMAIL || u.email === SHIPPED_EMAIL || u.email === COPY_EMAIL || u.email === COPY_HAND_EMAIL || u.email === COUNTS_EMAIL || u.email === PAIR_OUT_EMAIL || u.email === LAYERS_EMAIL || u.email === OUTBOX_EMAIL).map(u => u.id)
  for (const t of ['events', 'places', 'herd_lots', 'ranch_members', 'profiles']) {
    const col = t === 'herd_lots' ? 'created_by' : t === 'profiles' ? 'id' : 'user_id'
    if (!ids.length) continue
    const { error } = await admin.from(t).delete().in(col, ids)
    if (error) leftBehind.push(`${t} made by the ${ids.length} test accounts — ${why(error)}`)
  }
  const { data: ranches, error: ranchesErr } = await admin.from('ranches').select('id, name')
  if (ranchesErr) leftBehind.push(`the ${PREFIX} ranches — the list could not be read: ${why(ranchesErr)}`)
  const junk = ((ranches ?? []) as { id: string; name: string }[]).filter(r => r.name.startsWith(PREFIX)).map(r => r.id)
  if (junk.length) {
    const { error } = await admin.from('ranches').delete().in('id', junk)
    // Read back: which of them still stand is the answer, whatever the delete said.
    const { data: still, error: stillErr } = await admin.from('ranches').select('id, name').in('id', junk)
    for (const r of (still ?? []) as { id: string; name: string }[]) leftBehind.push(`ranch "${r.name}" (${r.id}) — ${why(error)}`)
    if (stillErr) leftBehind.push(`${junk.length} ranches, not known to be gone — ${error ? `the delete: ${why(error)}; ` : ''}reading them back: ${why(stillErr)}`)
  }
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) leftBehind.push(`account ${(users?.users ?? []).find(u => u.id === id)?.email ?? id} — ${why(error)}`)
  }
  const { error: fbErr } = await admin.from('feedback').delete().eq('url', SHIPPED_MARK)   // Block 56C: a crashed run's shipped-message rows (made directly, never real mail)
  if (fbErr) leftBehind.push(`a crashed run's shipped-message rows — ${why(fbErr)}`)
  if (leftBehind.length) console.log(`\nNOT CLEANED UP (${when}) — ${leftBehind.length}:\n${leftBehind.map(l => `  · ${l}`).join('\n')}\n`)
}

async function seed() {
  const { data: created, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true, user_metadata: { smoke: true } })
  if (error || !created.user) throw new Error(`createUser: ${error?.message}`)
  userId = created.user.id
  await admin.from('profiles').upsert({ id: userId, email: EMAIL })
  const { data: ranch, error: rErr } = await admin.from('ranches').insert({ name: `${PREFIX} ranch` }).select('id').single()
  if (rErr) throw new Error(`ranch: ${rErr.message}`)
  ranchId = ranch.id as string
  await admin.from('ranch_members').insert({ ranch_id: ranchId, user_id: userId, role: 'owner' })
  await admin.from('places').insert({ user_id: userId, ranch_id: ranchId, name: `${PREFIX} stack`, kind: 'stackyard' })
  lotId = randomUUID()
  await admin.from('herd_lots').insert({ id: lotId, ranch_id: ranchId, class: 'cows', name: `${PREFIX} bunch`, head_count: 40, avg_weight: 1100, weight_unit: 'lb', created_by: userId, updated_by: userId })
  await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, type: 'head_count_set', ts: new Date().toISOString(), schema_version: 1, payload: { lot_id: lotId, reason: 'created', source: 'manual', head_after: 40, head_before: null, schema_version: 1 } })
}

class OnlyDone extends Error {}

async function hold(page: Page, sel: string): Promise<boolean> {
  const box = await page.locator(sel).first().boundingBox()
  if (!box) return false
  await page.mouse.move(box.x + box.width / 2, box.y + Math.min(24, box.height / 2))
  await page.mouse.down()
  await page.waitForTimeout(650)
  await page.mouse.up()
  return (await page.locator('[data-audit="row-actions-sheet"]').count()) > 0
}

async function main() {
  const t0 = Date.now()
  console.log(`\nDryline — fast tier  (${BASE})\n`)
  await sweep('before the run')
  await seed()
  const browser = await chromium.launch()
  const ctx = await browser.newContext({
    baseURL: BASE, viewport: { width: 390, height: 844 },
    extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {},
  })
  const page = await ctx.newPage()
  // Block 55: every answer /api/opened gives this signed-in phone, from its first page on.
  const openedAnswers: number[] = []
  page.on('response', r => { try { if (new URL(r.url()).pathname === '/api/opened' && r.request().method() === 'POST') openedAnswers.push(r.status()) } catch { /* not a url */ } })
  try {
    // 1 — sign-in sticks
    const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: EMAIL })
    const tokenHash = link.data?.properties?.hashed_token
    if (!tokenHash) throw new Error(`generateLink: ${link.error?.message}`)
    await page.goto(`/auth/callback?token_hash=${tokenHash}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' })
    await page.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
    await page.goto('/today', { waitUntil: 'domcontentloaded' })
    // The header paints "Sign in" first and swaps to the account button once
    // the browser client has read the session — wait for the SWAP, not the
    // first paint, or this reads a signed-in page as a signed-out one.
    await page.locator('header [data-audit="account-button"]').waitFor({ timeout: 25_000 }).catch(() => {})
    const signedIn = await page.locator('header [data-audit="account-button"]').count()
    record('sign-in sticks and Today paints', signedIn === 1, signedIn === 1 ? 'account button present' : 'no account button — every check below is meaningless')
    if (signedIn !== 1) throw new Error('not signed in')
    // The phone contexts and the invite walkthrough are defined here, ahead of the ONLY lines, so ONLY=62 runs that section alone.
    const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    const phone = (ua: string) => browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ua, serviceWorkers: 'block', extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
    // ── Block 62 — from a texted link to a feeding logged ────────────────────
    // Its own ranch and its own person, so nothing below reads a feeding it did
    // not make: SMOKE-FAST invite ranch, and smoke-fast-invite@dryline.farm, who
    // signs up through the form the way an invited hand does. Invitations are
    // written the way the route writes them (the hash, never the token). No
    // check can prove a real iPhone keeps or drops its sign-in when the app is
    // put on the home screen — that is PK's test, named in every report.
    const inviteWalk = async () => { try {
      const FB_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/430.0.0.0;FBDV/iPhone15,2]'
      const MSGR_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/440.0.0.0;FBDV/iPhone15,2]'
      const FB_ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A.240205.004; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/440.0.0.0;]'
      const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
      const INVITE_RANCH = `${PREFIX} invite ranch`
      const { data: r2, error: r2Err } = await admin.from('ranches').insert({ name: INVITE_RANCH }).select('id').single()
      if (r2Err) throw new Error(`invite ranch: ${r2Err.message}`)
      const ranch2 = r2.id as string
      await admin.from('places').insert({ user_id: userId, ranch_id: ranch2, name: `${PREFIX} invite stack`, kind: 'stackyard' })
      const lot2 = randomUUID()
      await admin.from('herd_lots').insert({ id: lot2, ranch_id: ranch2, class: 'cows', name: `${PREFIX} invite bunch`, head_count: 30, avg_weight: 1100, weight_unit: 'lb', created_by: userId, updated_by: userId })
      await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranch2, type: 'head_count_set', ts: new Date().toISOString(), schema_version: 1, payload: { lot_id: lot2, reason: 'created', source: 'manual', head_after: 30, head_before: null, schema_version: 1 } })
      const newInvite = async () => {
        const token = randomBytes(32).toString('base64url')
        const { error } = await admin.from('invitations').insert({ ranch_id: ranch2, invited_email: INVITE_EMAIL, role: 'member', token_hash: createHash('sha256').update(token).digest('hex'), created_by: userId, expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString() })
        if (error) throw new Error(`invitation: ${error.message}`)
        return token
      }
      const flat = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
      const WIDE = `(function(){ return { wide: document.documentElement.scrollWidth, vw: window.innerWidth, tall: document.documentElement.scrollHeight, vh: window.innerHeight } })()`
      type Wide = { wide: number; vw: number; tall: number; vh: number }
      const sideways: string[] = []   // check 9, gathered as each surface is on screen
      const at320 = async (p: Page, what: string, landmark: string) => {
        await p.setViewportSize({ width: 320, height: 700 })
        const there = await p.locator(landmark).first().waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false)
        const m = await p.evaluate(WIDE) as Wide
        if (!there) sideways.push(`${what}: not on screen at 320 — nothing measured`)
        else if (m.wide > m.vw + 1) sideways.push(`${what}: ${m.wide} > ${m.vw}`)
        await p.setViewportSize({ width: 390, height: 700 })
        return there
      }

      // 62.1 — inside another app's browser the invite page says so first.
      const t1 = await newInvite()
      {
        const c = await phone(FB_UA)
        await c.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
        const p = await c.newPage()
        await p.goto(`/invite/${t1}`, { waitUntil: 'domcontentloaded' })
        const open = await p.locator('[data-audit="invite-open"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
        const lead = await p.evaluate(`(function(){
          var m = document.querySelector('main'); var f = m && m.firstElementChild; var card = document.querySelector('[data-audit="invite-inapp"]');
          var b = card ? card.getBoundingClientRect() : null; var o = document.querySelector('[data-audit="invite-open"]');
          var copy = document.querySelector('[data-audit="invite-inapp-copy"]');
          return { first: !!f && f === card, h1: Array.from(document.querySelectorAll('h1')).map(function(h){ return (h.innerText || '').trim() }), text: card ? card.innerText : '', above: !!(b && o) && b.bottom <= o.getBoundingClientRect().top + 1, banner: document.querySelectorAll('[data-audit="inapp-banner"]').length, copyH: copy ? Math.round(copy.getBoundingClientRect().height) : 0 }
        })()`) as { first: boolean; h1: string[]; text: string; above: boolean; banner: number; copyH: number }
        // A tap that lands before the page is ready copies nothing, and a read that does not wait for
        // the button's own "Copied" can beat the copy. So: tap, wait for "Copied", then read — and if the
        // button never said it, tap once more and say so. A button that does not copy still fails.
        const want = `${new URL(BASE).origin}/invite/${t1}`
        const copyBtn = p.locator('[data-audit="invite-inapp-copy"]')
        let taps = 0, saidCopied = false
        while (taps < 2 && !saidCopied) {
          taps++
          await copyBtn.click().catch(() => {})
          saidCopied = await p.locator('[data-audit="invite-inapp-copy"]', { hasText: 'Copied' }).waitFor({ timeout: 4_000 }).then(() => true).catch(() => false)
        }
        const clip = await p.evaluate('navigator.clipboard.readText()').catch(() => '(clipboard unreadable)') as string
        const copied = saidCopied && clip === want
        const copyStory = `${taps} tap${taps === 1 ? '' : 's — the first did nothing'}, button said Copied ${saidCopied}`
        await at320(p, 'invite page inside Facebook', '[data-audit="invite-inapp"]')
        // The two buttons still work: each lands on its own form, carrying the invite.
        await p.locator('[data-audit="invite-ctas"] a').first().click().catch(() => {})
        await p.waitForURL(u => u.pathname === '/signin', { timeout: 15_000 }).catch(() => {})
        const create = flat(await p.locator('main p.font-fraunces').first().innerText().catch(() => ''))
        const bannerElsewhere = await p.locator('[data-audit="inapp-banner"]').waitFor({ timeout: 8_000 }).then(() => 1).catch(() => 0)   // the proof this phone paints one at all
        const createNext = new URL(p.url()).searchParams.get('next')
        await p.goto(`/invite/${t1}`, { waitUntil: 'domcontentloaded' })
        await p.locator('[data-audit="invite-ctas"] a').nth(1).click().catch(() => {})
        await p.waitForURL(u => u.pathname === '/signin', { timeout: 15_000 }).catch(() => {})
        const have = flat(await p.locator('main p.font-fraunces').first().innerText().catch(() => ''))
        const haveNext = new URL(p.url()).searchParams.get('next')
        await c.close()
        const names: string[] = []
        for (const [ua, want] of [[MSGR_UA, 'Open this in Safari first.|Messenger'], [FB_ANDROID_UA, 'Open this in Chrome first.|Facebook']] as const) {
          const c2 = await phone(ua); const p2 = await c2.newPage()
          await p2.goto(`/invite/${t1}`, { waitUntil: 'domcontentloaded' })
          const h = flat(await p2.locator('[data-audit="invite-inapp"] h1').innerText({ timeout: 15_000 }).catch(() => ''))
          const steps = flat(await p2.locator('[data-audit="invite-inapp-steps"]').innerText().catch(() => ''))
          const [wh, wa] = want.split('|')
          names.push(h === wh && steps.includes(`corner of ${wa}`) ? `${wa}: "${h}"` : `WRONG ${wa}: "${h}" · "${steps.slice(0, 60)}"`)
          await c2.close()
        }
        const okText = /An account made inside this app’s browser is forgotten\./.test(lead.text) && /corner of Facebook/.test(lead.text)
        record('62 (ruling 1): inside Facebook the invite page leads with "Open this in Safari first." — the first thing on the page, why in one sentence, the menu steps, a Copy link that copies this invite, no banner over it — and both buttons still work; Messenger is named, Android says Chrome',
          open && lead.first && lead.above && lead.h1.length === 1 && lead.h1[0] === 'Open this in Safari first.' && okText && lead.banner === 0 && bannerElsewhere === 1 && lead.copyH >= 48 && copied && create === 'Create your account' && have === 'Sign in to Dryline' && createNext === `/invite/${t1}` && haveNext === `/invite/${t1}` && names.every(n => !n.startsWith('WRONG')),
          `invite open ${open} · card first in main ${lead.first}, above the invitation ${lead.above} · h1 [${lead.h1.join(' | ')}] · banner on the invite ${lead.banner}, on the sign-in page ${bannerElsewhere} · copy ${lead.copyH}px, ${copied ? 'copied this invite' : `clipboard held "${clip.replace(t1, '<token>').slice(0, 60)}"`} (${copyStory}) · buttons → "${create}" / "${have}", invite carried ${createNext === `/invite/${t1}` && haveNext === `/invite/${t1}`} · ${names.join(' · ')}`)
      }

      // 62.2 — the same page in a plain browser: no such card.
      {
        const c = await phone(IPHONE_UA); const p = await c.newPage()
        await p.goto(`/invite/${t1}`, { waitUntil: 'domcontentloaded' })
        const open = await p.locator('[data-audit="invite-open"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
        const card = await p.locator('[data-audit="invite-inapp"]').count()
        const h1 = flat(await p.locator('h1').first().innerText().catch(() => ''))
        await at320(p, 'invite page in Safari', '[data-audit="invite-open"]')
        record('62 (ruling 1): in a plain browser the invite page has no "Open this in Safari" card', open && card === 0 && /invited you to SMOKE-FAST invite ranch\.$/.test(h1), `invite open ${open} · card ${card} · h1 "${h1}"`)
        await c.close()
      }

      // 62.3 — a new person creates the account from the invite, on a phone:
      // the three steps, not /home. Walked through the form, every tap counted.
      const mc = await phone(IPHONE_UA)
      const mp = await mc.newPage()
      await mp.setViewportSize({ width: 390, height: 700 })
      const seen: string[] = []
      mp.on('framenavigated', f => { if (f === mp.mainFrame()) seen.push(new URL(f.url()).pathname.replace(/^\/invite\/.+/, '/invite/<token>')) })
      let memberId = ''
      {
        await mp.goto(`/invite/${t1}`, { waitUntil: 'domcontentloaded' })
        await mp.locator('[data-audit="invite-ctas"] a').first().click()                       // tap 1
        await mp.waitForURL(u => u.pathname === '/signin', { timeout: 15_000 })
        await mp.locator('input[type="email"]').fill(INVITE_EMAIL)                              // typed 1
        await mp.locator('input[type="password"]').fill(`${randomUUID()}aA1!`)                  // typed 2
        await mp.locator('[data-audit="signin-submit"]').click()                                // tap 2
        const landed = await mp.waitForURL(u => u.pathname === '/on-this-phone', { timeout: 40_000 }).then(() => true).catch(() => false)
        await mp.locator('[data-audit="on-this-phone"]').waitFor({ timeout: 15_000 }).catch(() => {})
        const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 })
        memberId = (users?.users ?? []).find(u => u.email === INVITE_EMAIL)?.id ?? ''
        const { count: joined } = memberId ? await admin.from('ranch_members').select('user_id', { count: 'exact', head: true }).eq('ranch_id', ranch2).eq('user_id', memberId) : { count: 0 }
        const s = await mp.evaluate(`(function(){
          var t = function(sel){ var e = document.querySelector(sel); return e ? (e.innerText || '').split(/\\s+/).join(' ').trim() : '' };
          var nn = document.querySelector('[data-audit="phone-not-now"]'); var b = nn ? nn.getBoundingClientRect() : null;
          return { h1: t('[data-audit="phone-ranch"]'), one: t('[data-audit="phone-step-1"]'), two: t('[data-audit="phone-step-2"]'), three: t('[data-audit="phone-step-3"]'), email: t('[data-audit="phone-email"]'), pictures: document.querySelectorAll('[data-audit="phone-pictures"] svg').length, notNow: nn ? (nn.innerText || '').trim() : '', notNowH: b ? Math.round(b.height) : 0, notNowBottom: b ? Math.round(b.bottom) : 0, tall: document.documentElement.scrollHeight, vh: window.innerHeight, wide: document.documentElement.scrollWidth, vw: window.innerWidth, bar: document.querySelectorAll('[data-audit="bottom-bar"], [data-audit="record-fab"], [data-audit="site-footer"]').length, sheet: document.querySelectorAll('[data-audit="install-nudge"]').length, quiet: (function(){ try { return !!JSON.parse(localStorage.getItem('dryline_install') || '{}').dismissedAt } catch (e) { return false } })() }
        })()`) as { h1: string; one: string; two: string; three: string; email: string; pictures: number; notNow: string; notNowH: number; notNowBottom: number; tall: number; vh: number; wide: number; vw: number; bar: number; sheet: number; quiet: boolean }
        const fits = s.tall <= s.vh && s.notNowBottom <= s.vh && s.wide <= s.vw + 1
        await at320(mp, 'the three-step screen', '[data-audit="on-this-phone"]')
        await mp.locator('[data-audit="phone-not-now"]').click().catch(() => {})                // tap 3
        const home = await mp.waitForURL(u => u.pathname === '/today', { timeout: 30_000 }).then(() => true).catch(() => false)
        record('62 (ruling 2): a new person who creates the account from the invite on a phone lands on three steps — "You\'re on <ranch>.", the two pictures, his own email, 390 × 700 with no scroll — and "Not now" reaches the ranch',
          landed && (joined ?? 0) === 1 && s.h1 === `You’re on ${INVITE_RANCH}.` && /^1\. Put Dryline on your home screen\./.test(s.one) && s.pictures === 2 && s.two === '2. Open Dryline from the home screen.' && s.email === INVITE_EMAIL && /It will email you a code\.$/.test(s.three) && s.notNow === `Not now — open ${INVITE_RANCH} here` && s.notNowH >= 48 && fits && s.bar === 0 && s.sheet === 0 && s.quiet && home,
          `went ${seen.filter((x, i) => x !== seen[i - 1]).join(' → ')} · member of the ranch ${joined ?? 0} · "${s.h1}" · pictures ${s.pictures} · step 3 "${s.three}" · "${s.notNow}" ${s.notNowH}px · page ${s.wide}×${s.tall} in ${s.vw}×${s.vh}${fits ? '' : ' — DOES NOT FIT'} · the ask marked made ${s.quiet} · Not now → ${home ? '/today' : new URL(mp.url()).pathname} · the walk to here: 3 screens, 3 taps, 2 things typed, no wait on mail`)
      }

      // 62.7 — a member who has recorded nothing sees the one line; after one
      // saved record it is gone, gone after a reload, and gone on a phone that
      // never saw it (the server's count, not this phone's memory).
      const feedOnce = async (want: number) => {
        await mp.locator('[data-audit="record-fab"], [data-audit="record-control"]').first().click().catch(() => {})
        await mp.getByRole('button', { name: /^Feed hay/ }).click().catch(() => {})
        await mp.getByLabel('Hay fed').fill('2').catch(() => {})
        await mp.getByRole('button', { name: 'Record feeding', exact: true }).click().catch(() => {})
        let n = 0
        for (let i = 0; i < 60 && n < want; i++) {
          n = (await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', ranch2).eq('user_id', memberId).eq('type', 'hay_fed')).count ?? 0
          if (n < want) await mp.waitForTimeout(500)
        }
        return n
      }
      {
        await mp.locator('main [data-audit="morning-top"]').waitFor({ timeout: 25_000 }).catch(() => {})
        const ranchHdr = flat(await mp.locator('[data-audit="header-ranch"]').first().innerText({ timeout: 15_000 }).catch(() => ''))
        const before = flat(await mp.locator('[data-audit="first-record-line"]').innerText({ timeout: 15_000 }).catch(() => ''))
        const lines = await mp.locator('[data-audit="first-record-line"]').count()
        await at320(mp, 'Today with the one line', '[data-audit="first-record-line"]')
        const fed = await feedOnce(1)
        const after = await mp.locator('[data-audit="first-record-line"]').count()
        await mp.reload({ waitUntil: 'domcontentloaded' })
        await mp.locator('main [data-audit="morning-top"]').waitFor({ timeout: 25_000 }).catch(() => {})
        await mp.waitForTimeout(1_500)
        const reloaded = await mp.locator('[data-audit="first-record-line"]').count()
        const other = await phone(IPHONE_UA); await other.addCookies(await mc.cookies()); const op = await other.newPage()
        await op.goto('/today', { waitUntil: 'domcontentloaded' })
        const otherTop = await op.locator('main [data-audit="morning-top"]').waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
        await op.waitForTimeout(1_500)
        const elsewhere = await op.locator('[data-audit="first-record-line"]').count()
        await other.close()
        record('62 (ruling 4): a member who has recorded nothing sees one line at the top of Today; after his first saved record it is gone, gone after a reload, and gone on another phone',
          ranchHdr === INVITE_RANCH && lines === 1 && before === 'Tap Record when something happens.' && fed === 1 && after === 0 && reloaded === 0 && otherTop && elsewhere === 0,
          `Today of "${ranchHdr}" · line "${before}" (${lines}) · feedings of his on the ranch ${fed} · after the save ${after} · after a reload ${reloaded} · on another phone ${otherTop ? elsewhere : 'Today did not paint'}`)

        // 62.5 — that screen was the install ask: a second save has earned the
        // Block 48 sheet (saves 2) and it stays shut, because the ask is on record.
        const fed2 = await feedOnce(2)
        const nudge = await mp.locator('[data-audit="install-nudge"]').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
        const mom = await mp.evaluate(`(function(){ try { return JSON.parse(localStorage.getItem('dryline_install') || '{}') } catch (e) { return {} } })()`) as { saves?: number; dismissedAt?: string | null }
        record('62 (ruling 2): after the three steps the install sheet does not open on the next two saves — both counted, the ask already made',
          fed2 === 2 && (mom.saves ?? 0) >= 2 && !!mom.dismissedAt && !nudge, `feedings ${fed2} · saves this phone counted ${mom.saves ?? 0} · ask on record ${!!mom.dismissedAt} · sheet ${nudge ? 'OPENED' : 'shut'}`)
      }

      // 62.4 — the same accept from the installed app, and from a desktop:
      // straight to the ranch, never the three steps. A fresh invitation each
      // time, the membership taken back first, the same signed-in person.
      {
        const straight = async (how: 'installed app' | 'desktop') => {
          await admin.from('ranch_members').delete().eq('ranch_id', ranch2).eq('user_id', memberId)
          const t = await newInvite()
          const c = how === 'desktop'
            ? await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
            : await phone(IPHONE_UA)
          await c.addCookies(await mc.cookies())
          if (how === 'installed app') await c.addInitScript("Object.defineProperty(navigator,'standalone',{get:function(){return true}})")
          const p = await c.newPage(); const went: string[] = []
          p.on('framenavigated', f => { if (f === p.mainFrame()) went.push(new URL(f.url()).pathname.replace(/^\/invite\/.+/, '/invite/<token>')) })
          await p.goto(`/invite/${t}`, { waitUntil: 'domcontentloaded' })
          const home = await p.waitForURL(u => u.pathname === '/today', { timeout: 40_000 }).then(() => true).catch(() => false)
          const { count } = await admin.from('ranch_members').select('user_id', { count: 'exact', head: true }).eq('ranch_id', ranch2).eq('user_id', memberId)
          await c.close()
          return { ok: home && (count ?? 0) === 1 && !went.includes('/on-this-phone'), said: `${how}: ${went.filter((x, i) => x !== went[i - 1]).join(' → ')} · member ${count ?? 0}` }
        }
        const a = await straight('installed app'), d = await straight('desktop')
        record('62 (ruling 2): the same accept from the installed app, and from a desktop, goes straight to the ranch — never the three steps', a.ok && d.ok, `${a.said} · ${d.said}`)
      }

      // 62.6 — the installed app, signed out, explains itself on the sign-in
      // page and offers the emailed code first, the password one tap under it.
      {
        const read = async (standalone: boolean) => {
          const c = await phone(IPHONE_UA)
          if (standalone) await c.addInitScript("Object.defineProperty(navigator,'standalone',{get:function(){return true}})")
          const p = await c.newPage()
          await p.goto('/signin', { waitUntil: 'domcontentloaded' })
          await p.locator('main input[type="email"]').waitFor({ timeout: 20_000 }).catch(() => {})
          if (standalone) await p.locator('[data-audit="signin-installed-line"]').waitFor({ timeout: 10_000 }).catch(() => {})
          else await p.waitForTimeout(1_500)
          const line = flat(await p.locator('[data-audit="signin-installed-line"]').innerText({ timeout: 1_000 }).catch(() => ''))
          const heading = flat(await p.locator('main p.font-fraunces').first().innerText().catch(() => ''))
          const submit = flat(await p.locator('main form button[type="submit"]').innerText().catch(() => ''))
          const pw = await p.locator('main input[type="password"]').count()
          const order = await p.evaluate(`(function(){ var l = document.querySelector('[data-audit="signin-installed-line"]'); var f = document.querySelector('main form'); return !!(l && f) && l.getBoundingClientRect().bottom <= f.getBoundingClientRect().top + 1 })()`) as boolean
          let pwAfter = pw
          if (standalone) {
            await at320(p, 'sign-in in the installed app', '[data-audit="signin-installed-line"]')
            await p.getByRole('button', { name: /Use a password instead/ }).click().catch(() => {})
            pwAfter = await p.locator('main input[type="password"]').count()
          }
          const path = new URL(p.url()).pathname
          await c.close()
          return { line, heading, submit, pw, pwAfter, order, path }
        }
        const inApp = await read(true), plain = await read(false)
        record('62 (ruling 3): opened from the home screen and signed out, the sign-in page says "Sign in once on this phone. After that it stays signed in." above the form, offers the emailed code first and the password under it; in a browser the line is not there',
          inApp.path === '/signin' && plain.path === '/signin' && inApp.heading === 'Sign in to Dryline' && inApp.line === 'Sign in once on this phone. After that it stays signed in.' && inApp.order && inApp.submit === 'Send code' && inApp.pw === 0 && inApp.pwAfter === 1 && plain.line === '' && plain.pw === 1 && plain.submit === 'Sign in',
          `installed: "${inApp.line}" above the form ${inApp.order} · first button "${inApp.submit}" · password after one tap ${inApp.pwAfter} · browser: line "${plain.line}" · button "${plain.submit}"`)
      }

      // 62.8 — the owner can text the link. On a phone the People card carries
      // "Text it", an sms: address whose body holds this invitation's link and
      // the words; on a desktop it is not there. The card says once who must
      // sign up. The invitation is taken back afterwards.
      {
        // Resend's own sink address: the invitation mail production sends goes nowhere and bounces nothing.
        const TEXT_EMAIL = 'delivered@resend.dev'
        const card = async (how: 'iphone' | 'android' | 'desktop') => {
          await admin.from('invitations').delete().eq('invited_email', TEXT_EMAIL).eq('ranch_id', ranchId)
          const c = how === 'desktop'
            ? await browser.newContext({ baseURL: BASE, viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
            : await phone(how === 'android' ? ANDROID_UA : IPHONE_UA)
          await c.addCookies(await ctx.cookies())
          const p = await c.newPage()
          await p.goto('/account', { waitUntil: 'domcontentloaded' })
          const form = await p.locator('[data-audit="invite-form"]').waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
          await p.getByLabel('Their email').fill(TEXT_EMAIL).catch(() => {})
          await p.locator('[data-audit="invite-form"] button[type="submit"]').click().catch(() => {})
          const sent = await p.locator('[data-audit="invite-sent"]').waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
          const link = flat(await p.locator('[data-audit="invite-link"]').innerText().catch(() => ''))
          const must = flat(await p.locator('[data-audit="invite-must"]').innerText().catch(() => ''))
          const musts = await p.locator('[data-audit="invite-sent"]').evaluate((e, m) => ((e as HTMLElement).innerText.split(m).length - 1), TEXT_EMAIL).catch(() => -1)
          const n = await p.locator('[data-audit="invite-text-it"]').count()
          const href = n ? (await p.locator('[data-audit="invite-text-it"]').getAttribute('href')) ?? '' : ''
          const box = n ? await p.locator('[data-audit="invite-text-it"]').boundingBox() : null
          const word = n ? flat(await p.locator('[data-audit="invite-text-it"]').innerText()) : ''
          if (how === 'iphone' && sent) await at320(p, 'the People card with a link on it', '[data-audit="invite-text-it"]')
          await c.close()
          const m = /^sms:([&?])body=(.*)$/.exec(href)
          return { form, sent, link, must, musts, n, sep: m?.[1] ?? '', body: m ? decodeURIComponent(m[2]) : '', h: box ? Math.round(box.height) : 0, word }
        }
        const i = await card('iphone'), a = await card('android'), d = await card('desktop')
        await admin.from('invitations').delete().eq('invited_email', TEXT_EMAIL).eq('ranch_id', ranchId)
        const want = (c: { link: string }, b: string) => `${EMAIL} invited you to ${PREFIX} ranch on Dryline. Open this in ${b}: ${c.link}`
        const linkOk = (l: string) => l.startsWith(`${new URL(BASE).origin}/invite/`) && l.length > new URL(BASE).origin.length + 30
        record('62 (ruling 5): on a phone the People card has "Text it" — an sms: address whose body is the words and this invitation\'s link, Safari on an iPhone and Chrome on Android — and says once who must sign up; on a desktop there is no "Text it"',
          i.form && i.sent && a.sent && d.sent && linkOk(i.link) && linkOk(a.link) && i.n === 1 && i.word === 'Text it' && i.h >= 48 && i.sep === '&' && i.body === want(i, 'Safari') && a.n === 1 && a.sep === '?' && a.body === want(a, 'Chrome') && d.n === 0 && i.must === `They must sign up with ${TEXT_EMAIL}.` && d.must === i.must && i.musts === 2,
          `iPhone: ${i.sent ? `"${i.word}" ${i.h}px · sms:${i.sep}body · "${i.body.replace(/\/invite\/.*$/, '/invite/<token>')}" · body holds the link on the card ${i.body.endsWith(i.link) && linkOk(i.link)}` : `no link on the card (form ${i.form})`} · Android: ${a.n} · sms:${a.sep}body · names ${/Chrome/.test(a.body) ? 'Chrome' : 'NOT Chrome'} · desktop: "Text it" ${d.n} · "${i.must}" · the address is on the card ${i.musts} times (the heading and that line)`)
      }

      // 62.9 — 320 wide, every surface this block touched.
      record('62: no sideways scroll at 320 on the invite page (inside Facebook and in Safari), the three-step screen, Today with the one line, the installed app\'s sign-in and the People card',
        sideways.length === 0, sideways.length ? sideways.join(' · ') : 'six surfaces, each on screen when measured')
      await mc.close()
    } catch (e) {
      record('62: the invite walkthrough ran to the end', false, e instanceof Error ? e.message.slice(0, 160) : String(e))
    } }
    // ONLY=67: sign-in and the first-minute section alone (a section that was fixed is rerun by itself, never the whole tier).
    if (process.env.ONLY === '67') { await firstMinuteChecks({ browser, BASE, BYPASS, admin, record, PREFIX, FOUR, ownerCtx: ctx }); throw new OnlyDone() }
    if (process.env.ONLY === '56C') { await shippedChecks({ browser, BASE, BYPASS, admin, record, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === '71') { await copyChecks({ browser, BASE, BYPASS, admin, record, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === '68') { await countTrailChecks({ browser, BASE, BYPASS, admin, record, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === '72') { await pairOutChecks({ browser, BASE, BYPASS, admin, record, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === '75') { await layerSweepChecks({ browser, BASE, BYPASS, admin, record, gap, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === 'outbox') { await outboxTimerChecks({ browser, BASE, BYPASS, admin, record, PREFIX }); throw new OnlyDone() }
    if (process.env.ONLY === '62') { await inviteWalk(); throw new OnlyDone() }

    // 2 — every screen paints its own landmark, not just a 200
    const screens: [string, string][] = [
      // Block 52: Today's landmark is its own top — your place, weather, cattle,
      // news. (The ledger tabs it used to be read by are under Ranch now.)
      ['/today', 'main [data-audit="morning-top"]'],
      ['/ranch/cattle', '[data-audit="lot-row"]'],
      ['/ranch/places', '[data-audit="place-row"], #places-unplaced, [data-audit="capture-choose"]'],
      ['/ranch/activity', 'main h1, [data-audit="activity-row"]'],
      ['/hay', 'main h1'],
      ['/account', 'main h1'],
    ]
    const bad: string[] = []
    for (const [path, landmark] of screens) {
      const res = await page.goto(path, { waitUntil: 'domcontentloaded' }).catch(() => null)
      // waitFor, not isVisible: isVisible answers immediately, so it asks
      // whether the page had painted BEFORE it had a chance to.
      const painted = await page.locator(landmark).first().waitFor({ state: 'visible', timeout: 12_000 }).then(() => true).catch(() => false)
      if (!res || res.status() >= 400 || !painted) bad.push(`${path} (${res?.status() ?? 'no answer'}${painted ? '' : ', nothing painted'})`)
    }
    record(`every screen paints — ${screens.length} of them`, bad.length === 0, bad.length ? bad.join(' · ') : screens.map(s => s[0]).join(' '))

    // 2b — Session 1 (3): the header is right from the FIRST byte. The server
    // paints Account for a signed-in member; "Sign in" never shows for a beat.
    // Read off the HTML as sent, not the hydrated page.
    {
      const cookie = (await ctx.cookies()).map(c => `${c.name}=${c.value}`).join('; ')
      const hdr: Record<string, string> = { cookie, ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}) }
      const wrong: string[] = []
      for (const path of ['/ranch?tab=ground', '/today', '/account']) {   // Session 3b: Places is Ground now
        const html = await fetch(`${BASE}${path}`, { headers: hdr, redirect: 'manual' }).then(r => r.status === 200 ? r.text() : `status ${r.status}`)
        const head = html.slice(0, html.indexOf('</header>') + 9)
        const account = /data-audit="account-button"/.test(head), signin = /href="\/signin"/.test(head)
        if (!account || signin) wrong.push(`${path}: ${account ? 'Account' : 'no Account'}${signin ? ' + Sign in' : ''}${/^status/.test(html) ? ` (${html})` : ''}`)
      }
      record('the header says Account from the first byte on every private screen — never Sign in for a beat', wrong.length === 0, wrong.length ? wrong.join(' · ') : '/ranch?tab=ground /today /account')
    }

    // 2d — Block 55: the signed-in shell notes the open ONCE for the ranch's day,
    // however many screens are loaded after it, and a signed-out phone sends
    // nothing. Identity: this is the SMOKE-FAST owner (check 1) on the SMOKE-FAST
    // ranch, and the row is read back by ranch and person. By now this page has
    // loaded Today and six more screens — nine document loads, one phone.
    {
      const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' })
      await page.goto('/today', { waitUntil: 'domcontentloaded' })
      for (let i = 0; i < 16 && openedAnswers.length === 0; i++) await page.waitForTimeout(500)
      await page.waitForTimeout(1_500)
      const read = await admin.from('app_opens').select('day, opens, installed, first_at').eq('ranch_id', ranchId).eq('user_id', userId)
      const rows = (read.data ?? []) as { day: string; opens: number; installed: boolean; first_at: string | null }[]
      const kept = await page.evaluate(`(function(){ try { var k = JSON.parse(localStorage.getItem('dryline_app_opens_v1') || 'null'); return k ? { waiting: (k.waiting || []).length, sent: Object.keys(k.sent || {}).length } : null } catch (e) { return null } })()`) as { waiting: number; sent: number } | null
      record('55 (ruling 3): a signed-in phone notes the open once for the ranch\'s day — one send, one row with opens 1, nothing waiting — across every screen it loaded',
        !read.error && openedAnswers.length === 1 && openedAnswers[0] === 200 && rows.length === 1 && rows[0].day === today && rows[0].opens === 1 && rows[0].installed === false && !!rows[0].first_at && kept?.waiting === 0 && kept?.sent === 1,
        `answers from /api/opened: ${openedAnswers.length ? openedAnswers.join(', ') : 'none sent'} · ${read.error ? `app_opens could not be read (${read.error.message})` : `rows ${rows.length}${rows[0] ? ` (day ${rows[0].day}, opens ${rows[0].opens}, installed ${rows[0].installed})` : ''}`} · the ranch's day ${today} · on the phone: ${kept ? `${kept.sent} sent, ${kept.waiting} waiting` : 'nothing kept'}`)

      const oc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
      const op = await oc.newPage()
      const outAsked: string[] = []
      op.on('request', r => { try { if (new URL(r.url()).pathname === '/api/opened') outAsked.push(r.method()) } catch { /* not a url */ } })
      await op.goto('/today', { waitUntil: 'domcontentloaded' }).catch(() => {})
      const outPainted = await op.locator('header a[href="/signin"], header [data-audit="sign-in"]').first().waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
      await op.waitForTimeout(7_000)
      record('55 (ruling 3): signed out, nothing is sent', outPainted && outAsked.length === 0, `${outPainted ? 'the header says Sign in' : 'could not confirm the page was signed out'} · requests to /api/opened: ${outAsked.length}`)
      await oc.close()
      await admin.from('app_opens').delete().eq('ranch_id', ranchId)
    }

    // 2c — Block 53 (ruling 1), as Block 56A left it: Tell PK — one tap, any
    // screen, and the words actually reach PK. Sent as the Test Ranch's HAND, so the mail
    // has a ranch and a role to carry. "Tell PK" is in the header; the sheet
    // takes the words; Send lands a row with the page it came from, and the
    // route answers with what became of the mail: the provider's own id and
    // the subject it was handed. Mail switched off on BASE is a GAP, named —
    // the send could not be proven end to end. One mail to PK per run.
    {
      const fc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
      const fp = await fc.newPage()
      const HAND = 'kiehl.preston+testhand@gmail.com'
      const fl = await admin.auth.admin.generateLink({ type: 'magiclink', email: HAND })
      const handId = fl.data?.user?.id ?? null
      await fp.goto(`/auth/callback?token_hash=${fl.data?.properties?.hashed_token}&type=magiclink&next=/ranch/cattle`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await fp.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      await fp.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
      const ranch = ((await fp.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => fp.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
      const { data: mem } = handId ? await admin.from('ranch_members').select('role, ranches(name)').eq('user_id', handId).order('created_at', { ascending: true }).limit(1).maybeSingle() : { data: null }
      const rel = (mem?.ranches ?? null) as { name?: string } | { name?: string }[] | null
      const ranchName = ((Array.isArray(rel) ? rel[0]?.name : rel?.name) ?? '').trim()
      const words = `SMOKE-FAST ${Date.now()}: the count is off by one`
      if (!/Test Ranch/i.test(ranch) || !handId || !ranchName) {
        record('53 (ruling 1): Tell PK, sent by a Test Ranch hand, saves the words and mails PK with the ranch in the subject', false, `could not confirm the Test Ranch's hand (header says "${ranch}", membership ranch "${ranchName}") — nothing sent`)
      } else {
        // ── Block 56A: "Tell PK", in words, one control, and typed words kept ──
        // The same signed-in hand. Identity is the header's ranch name above.
        {
          const SHOT = `(function(){
            var r = function(sel){ var e = document.querySelector(sel); if (!e) return null; var b = e.getBoundingClientRect(); var cs = getComputedStyle(e); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), text: (e.innerText || '').trim(), shown: cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 }; };
            return { tell: r('header [data-audit="tell-pk"]'), acct: r('header [data-audit="account-button"]'), ranch: r('header [data-audit="header-ranch"]'), old: document.querySelectorAll('[data-audit="something-wrong"]').length, wide: document.documentElement.scrollWidth, vw: window.innerWidth };
          })()`
          type Box = { x: number; y: number; w: number; h: number; right: number; text: string; shown: boolean } | null
          const wrong: string[] = [], seen: string[] = []
          for (const width of [390, 320]) {
            await fp.setViewportSize({ width, height: 844 })
            for (const path of ['/today', '/ranch', '/markets', '/weather']) {
              await fp.goto(path, { waitUntil: 'domcontentloaded' })
              await fp.locator('header [data-audit="tell-pk"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
              await fp.locator('header [data-audit="header-ranch"]').waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
              const m = await fp.evaluate(SHOT) as { tell: Box; acct: Box; ranch: Box; old: number; wide: number; vw: number }
              const bad: string[] = []
              if (!m.tell || !m.tell.shown || m.tell.text !== 'Tell PK') bad.push(`"Tell PK" not painted as words ("${m.tell?.text ?? 'missing'}")`)
              else { if (m.tell.h < 48) bad.push(`target ${m.tell.h}px`); if (m.tell.right > m.vw || m.tell.x < 0) bad.push('off the screen') }
              if (!m.acct || !m.acct.shown || m.acct.right > m.vw) bad.push('Account missing or cut off')
              if (!m.ranch || !m.ranch.shown || !/Test Ranch/i.test(m.ranch.text) || m.ranch.w < 60) bad.push(`ranch name ${m.ranch ? `${m.ranch.w}px "${m.ranch.text}"` : 'missing'}`)
              if (m.old) bad.push('the old flag is still there')
              if (m.wide > m.vw + 1) bad.push(`scrolls sideways (${m.wide} > ${m.vw})`)
              if (bad.length) wrong.push(`${width} ${path}: ${bad.join(', ')}`)
              else if (path === '/today') seen.push(`${width}: ranch name ${m.ranch!.w}px · Tell PK ${m.tell!.w}×${m.tell!.h} · Account ${m.acct!.w}px`)
            }
          }
          record('56A (ruling 1): "Tell PK" is in the header as words at 390 and 320 on Today, Ranch, Markets and Weather — 48 px, with the ranch name and Account, nothing off the screen',
            wrong.length === 0, wrong.length ? wrong.join(' · ') : seen.join(' · '))

          // The sheet: one box, one button, the ruled words — and nothing else.
          await fp.setViewportSize({ width: 390, height: 844 })
          await fp.goto('/ranch', { waitUntil: 'domcontentloaded' })
          await fp.locator('header [data-audit="tell-pk"]').click().catch(() => {})
          await fp.locator('[data-audit="tell-pk-sheet"]').waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
          const sheet = await fp.evaluate(`(function(){
            var s = document.querySelector('[data-audit="tell-pk-sheet"]'); if (!s) return null;
            var ta = s.querySelector('textarea');
            return { fields: s.querySelectorAll('textarea, input, select').length, buttons: Array.from(s.querySelectorAll('button, a[href]')).map(function(b){ return (b.innerText || '').trim() }), title: ((s.querySelector('[data-audit="tell-pk-title"]') || {}).innerText || '').trim(), placeholder: ta ? ta.getAttribute('placeholder') : '', text: (s.innerText || '').split(/\\s+/).join(' ').trim() };
          })()`) as { fields: number; buttons: string[]; title: string; placeholder: string; text: string } | null
          record('56A (ruling 1): the Tell PK sheet is its title, one box asking "What do you want, or what went wrong?" and one button, Send to PK — nothing else',
            !!sheet && sheet.fields === 1 && sheet.buttons.length === 1 && sheet.buttons[0] === 'Send to PK' && sheet.title === 'Tell PK' && sheet.placeholder === 'What do you want, or what went wrong?' && sheet.text === 'Tell PK Send to PK',
            sheet ? `${sheet.fields} field · buttons [${sheet.buttons.join(', ')}] · placeholder "${sheet.placeholder}" · every painted word: "${sheet.text}"` : 'the sheet did not open — nothing read')

          // Ruling 3: typed, closed, another tab, reopened — the words are in the box.
          const draft = `SMOKE-FAST draft ${Date.now()}: a gate count on the Ranch tab`
          await fp.locator('[data-audit="tell-pk-words"]').fill(draft).catch(() => {})
          await fp.keyboard.press('Escape')
          const closed = await fp.locator('[data-audit="tell-pk-sheet"]').waitFor({ state: 'hidden', timeout: 8_000 }).then(() => true).catch(() => false)
          await fp.goto('/markets', { waitUntil: 'domcontentloaded' })
          await fp.locator('header [data-audit="tell-pk"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
          const onMarkets = new URL(fp.url()).pathname
          await fp.locator('header [data-audit="tell-pk"]').click().catch(() => {})
          await fp.locator('[data-audit="tell-pk-sheet"]').waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
          const back = await fp.locator('[data-audit="tell-pk-words"]').inputValue().catch(() => '(no box)')
          record('56A (ruling 3): words typed into Tell PK and left unsent are in the box when the sheet is opened again on another tab',
            closed && onMarkets === '/markets' && back === draft, `typed on /ranch · sheet closed ${closed} · reopened on ${onMarkets} · the box holds "${back.slice(0, 70)}"`)
          await fp.locator('[data-audit="tell-pk-words"]').fill('').catch(() => {})
          await fp.keyboard.press('Escape')

          // Ruling 2: one feedback control. Account has no second one, and its Help line points at Tell PK.
          await fp.goto('/account', { waitUntil: 'domcontentloaded' })
          const helpLine = ((await fp.locator('[data-audit="help-feedback"]').waitFor({ timeout: 25_000 }).then(() => fp.locator('[data-audit="help-feedback"]').innerText()).catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
          const second = await fp.evaluate(`(function(){ var m = document.querySelector('main'); if (!m) return -1; return m.querySelectorAll('#acct-feedback, textarea').length + Array.from(m.querySelectorAll('button')).filter(function(b){ return /^(👍|😐|👎|Good|Meh|Bad|Send feedback|Feedback)/i.test((b.innerText || '').trim()) }).length + Array.from(m.querySelectorAll('h2')).filter(function(h){ return /^feedback$/i.test((h.innerText || '').trim()) }).length })()`) as number
          record('56A (ruling 2): Account has no second feedback control, and its Help line says where Tell PK is',
            second === 0 && helpLine === 'Want something, or something wrong? Tap Tell PK at the top of any screen.', `feedback controls on Account ${second < 0 ? 'unreadable (no main)' : second} · Help line "${helpLine}"`)
          await fp.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
          await fp.locator('header [data-audit="tell-pk"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
        }
        await fp.locator('header [data-audit="tell-pk"]').click().catch(() => {})
        await fp.locator('[data-audit="tell-pk-words"]').fill(words).catch(() => {})
        const answered = fp.waitForResponse(r => new URL(r.url()).pathname === '/api/feedback' && r.request().method() === 'POST', { timeout: 20_000 }).catch(() => null)
        await fp.locator('[data-audit="tell-pk-send"]').click().catch(() => {})
        const res = await answered
        const json = (res ? await res.json().catch(() => null) : null) as { ok?: boolean; mail?: { state?: string; id?: string; subject?: string } } | null
        const sent = await fp.locator('[data-audit="tell-pk-sent"]').waitFor({ timeout: 15_000 }).then(() => fp.locator('[data-audit="tell-pk-sent"]').innerText()).then(t => t.trim() === 'Sent. PK will read it.').catch(() => false)
        const { data: rows } = await admin.from('feedback').select('id, message, page_path').eq('user_id', handId).eq('message', words).limit(1)
        const row = rows?.[0] ?? null
        const kept = sent && json?.ok === true && !!row && row.page_path === '/ranch/cattle'
        const mail = json?.mail ?? {}
        const subjectOk = (mail.subject ?? '').startsWith(`[TEST] [Dryline feedback] ${ranchName} — `) && /off by one/.test(mail.subject ?? '')
        const off = mail.state === 'off'
        record('53 (ruling 1): Tell PK, sent by a Test Ranch hand, saves the words and mails PK with the ranch in the subject — a suite\'s mail starts "[TEST] "',
          kept && (off || (mail.state === 'sent' && !!mail.id && subjectOk)),
          `"Sent. PK will read it." on screen ${sent} · route ${res?.status() ?? 'no answer'} · row ${row ? `page ${row.page_path}` : 'none'} · mail ${mail.state ?? 'not reported'}${mail.id ? ` · provider id ${mail.id}` : ''}${mail.subject ? ` · subject "${mail.subject}"` : ''} · role on the ranch: ${mem?.role ?? '?'}${off ? ' · GAP: mail is switched off on this BASE (EMAILS_DISABLED) — the row is proven, the send is NOT proven end to end' : ''}`)
        // Block 56B: the same row carries the ranch it was sent from (076's column).
        {
          const { data: m2 } = await admin.from('ranch_members').select('ranch_id').eq('user_id', handId).order('created_at', { ascending: true }).limit(1).maybeSingle()
          const stamped = row ? await admin.from('feedback').select('ranch_id').eq('id', row.id).maybeSingle() : null
          const got = (stamped?.data as { ranch_id?: string | null } | null)?.ranch_id ?? null
          record('56B (ruling 4): the Tell PK row carries the ranch it was sent from', !!row && !!m2?.ranch_id && got === m2.ranch_id,
            !row ? 'no row to read' : stamped?.error ? `ranch_id could not be read (${stamped.error.message})` : `row's ranch ${got ? (got === m2?.ranch_id ? `is ${ranchName}` : 'is a DIFFERENT ranch') : 'is empty'}`)
        }
        if (row) await admin.from('feedback').delete().eq('id', row.id)
      }
      await fc.close()
    }

    // 2d — Session 1 (2), moved by Block 48 (R3): the home-screen walkthrough
    // lives under Help on Account now, never painted on a first load of Today.
    // An iPhone gets the line there, with the three steps and two pictures
    // behind one tap; Today paints no line at all.
    // serviceWorkers: 'block' — once the worker claims a page, ITS fetch of a
    // navigation carries Chromium's own user agent, not the context's, so a
    // server-side phone read painted nothing (both Today and Account, through
    // the worker, came back as a desktop). A real phone's worker carries the
    // real phone. The phone contexts here talk to the server directly.
    {
      const ios = await phone(IPHONE_UA)
      // The same session, carried over: a second magic link for one address
      // trips the sign-in limit (f011074), and a page that lands on /signin
      // has no line to find. Identity first: the page must be Account.
      await ios.addCookies(await ctx.cookies())
      const ip = await ios.newPage()
      await ip.goto('/today', { waitUntil: 'domcontentloaded' })
      await ip.locator('main [data-audit="morning-top"]').waitFor({ timeout: 15_000 }).catch(() => {})
      const onToday = await ip.locator('[data-audit="install-line"]').count()
      await ip.goto('/account', { waitUntil: 'domcontentloaded' })
      const landed = new URL(ip.url()).pathname
      const line = await ip.locator('[data-audit="install-line"]').first().waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
      const lineWords = ((await ip.locator('[data-audit="install-line"]').first().innerText().catch(() => '')) ?? '').trim()
      // Block 62: the line goes to the three steps (the sheet it used to open is gone).
      await ip.locator('[data-audit="install-line"]').first().click().catch(() => {})
      const there = await ip.waitForURL(u => u.pathname === '/on-this-phone', { timeout: 15_000 }).then(() => true).catch(() => false)
      await ip.locator('[data-audit="phone-pictures"]').waitFor({ timeout: 10_000 }).catch(() => {})
      const pictures = await ip.locator('[data-audit="phone-pictures"] svg').count()
      const words = ((await ip.locator('[data-audit="on-this-phone"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      record('home-screen walkthrough: an iPhone gets "Put Dryline on this phone" under Help on Account, and it opens the three steps with Share and Add to Home Screen pictured; Today paints no line',
        landed === '/account' && line && lineWords === 'Put Dryline on this phone →' && there && pictures === 2 && /Share/.test(words) && /Add to Home Screen/.test(words) && onToday === 0,
        `page ${landed} · line "${lineWords}" · opened the three steps ${there} · pictures ${pictures} · line on Today ${onToday}`)
      await ios.close()
    }

    // 7 — Block 48: the manifest is whole, and /start lands where the person
    // works. Read as served: the JSON itself, every shortcut answering with
    // our own page, both screenshots answering as PNG, and the redirect by
    // session — Today either way since Block 51 (signed out it is the morning page).
    {
      const cookie = (await ctx.cookies()).map(c => `${c.name}=${c.value}`).join('; ')
      const bypass: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}
      const faults: string[] = []
      const res = await fetch(`${BASE}/manifest.webmanifest`, { headers: bypass })
      const m = res.ok ? await res.json().catch(() => null) as null | { id?: string; scope?: string; start_url?: string; display?: string; icons?: { src: string; sizes: string; purpose?: string }[]; shortcuts?: { name: string; url: string }[]; screenshots?: { src: string; form_factor?: string }[] } : null
      if (!m) faults.push(`manifest ${res.status}`)
      else {
        if (m.id !== '/') faults.push(`id ${m.id}`)
        if (m.scope !== '/') faults.push(`scope ${m.scope}`)
        if (m.start_url !== '/start?source=pwa') faults.push(`start_url ${m.start_url}`)
        if (m.display !== 'standalone') faults.push(`display ${m.display}`)
        if (!(m.icons ?? []).some(i => i.purpose === 'maskable' && i.sizes === '512x512')) faults.push('no 512 maskable icon')
        if ((m.icons ?? []).filter(i => i.purpose === 'any').length < 2) faults.push('the any icons are gone')
        const names = (m.shortcuts ?? []).map(x => x.name)
        if (names.join('|') !== 'Record feed|Count cattle|Markets') faults.push(`shortcuts ${names.join(', ') || 'none'}`)
        // Each shortcut's own landmark, as painted: the tally has no header.
        const landmark: Record<string, RegExp> = { 'Record feed': /data-audit="morning-top"/, 'Count cattle': /Count at a gate/, 'Markets': />Markets</ }
        for (const sc of m.shortcuts ?? []) {
          const r = await fetch(`${BASE}${sc.url}`, { headers: { cookie, ...bypass }, redirect: 'follow' })
          const html = r.ok ? await r.text() : ''
          if (!r.ok || !(landmark[sc.name] ?? /data-audit="column"/).test(html)) faults.push(`${sc.name} → ${sc.url} answered ${r.status}${r.ok ? ', not its screen' : ''}`)
        }
        const shots = (m.screenshots ?? []).filter(x => x.form_factor === 'narrow')
        if (shots.length !== 2) faults.push(`${shots.length} narrow screenshots`)
        for (const sh of shots) {
          const r = await fetch(`${BASE}${sh.src}`, { headers: bypass })
          if (!r.ok || !/image\/png/.test(r.headers.get('content-type') ?? '')) faults.push(`${sh.src} answered ${r.status} ${r.headers.get('content-type') ?? ''}`)
        }
        for (const [who, hdr, want] of [['signed out', bypass, '/today'], ['signed in', { cookie, ...bypass }, '/today']] as const) {
          const r = await fetch(`${BASE}/start?source=pwa`, { headers: hdr, redirect: 'manual' })
          const to = r.headers.get('location') ?? ''
          if (!(r.status >= 300 && r.status < 400) || new URL(to, BASE).pathname !== want) faults.push(`/start ${who} → ${r.status} ${to || 'no location'}`)
        }
      }
      record('the manifest is whole — id, scope, start_url, maskable icon, three shortcuts at our screens, two narrow screenshots — and /start sends a phone to Today, signed in or out',
        faults.length === 0, faults.length ? faults.join(' · ') : 'manifest ok · shortcuts answer · screenshots png · /start → /today, /today')
    }

    // 8 — Block 48 (R3): the install ask never shows on a first load and never
    // inside the installed app. Three readings on one signed-in iPhone: a
    // fresh phone on its first load (no sheet); the same phone on its second
    // day (the sheet, with the steps — the proof the check can see one at
    // all); and that second day opened from the home screen (no sheet).
    const SECOND_DAY = JSON.stringify({ days: ['2026-01-01'], saves: 0, checks: 0, dismissedAt: null, installedAt: null })
    const nudgeOn = async (opts: { ua: string; seed?: string; standalone?: boolean }) => {
      const c = await phone(opts.ua)
      await c.addCookies(await ctx.cookies())
      // Strings, not functions: under tsx a function arrives with an esbuild
      // helper (__name) the page does not have, and the override never runs.
      if (opts.seed) await c.addInitScript(`try{localStorage.setItem('dryline_install',${JSON.stringify(opts.seed)})}catch(e){}`)
      if (opts.standalone) await c.addInitScript("Object.defineProperty(navigator,'standalone',{get:function(){return true}})")
      const p = await c.newPage()
      await p.goto('/today', { waitUntil: 'domcontentloaded' })
      await p.locator('main [data-audit="morning-top"]').waitFor({ timeout: 15_000 }).catch(() => {})
      const shown = await p.locator('[data-audit="install-nudge"]').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
      const text = shown ? ((await p.locator('[data-audit="install-nudge"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ') : ''
      const steps = shown ? await p.locator('[data-audit="install-nudge-steps"] li').count() : 0
      const inApp = shown ? await p.locator('[data-audit="install-nudge-inapp"]').count() : 0
      const copy = shown ? await p.locator('[data-audit="install-nudge-copy"]').count() : 0
      const page_ = new URL(p.url()).pathname
      await c.close()
      return { shown, text, steps, inApp, copy, page: page_ }
    }
    {
      const first = await nudgeOn({ ua: IPHONE_UA })
      const second = await nudgeOn({ ua: IPHONE_UA, seed: SECOND_DAY })
      const installed = await nudgeOn({ ua: IPHONE_UA, seed: SECOND_DAY, standalone: true })
      record('the install ask: nothing on a first load, the sheet with the three steps on a second day, nothing when opened from the home screen',
        first.page === '/today' && !first.shown && second.shown && second.steps === 3 && /home screen/.test(second.text) && /no signal/.test(second.text) && !installed.shown,
        `first load ${first.shown ? 'SHOWN' : 'none'} · second day ${second.shown ? `shown, ${second.steps} steps` : 'NOT shown'} · home-screen app ${installed.shown ? 'SHOWN' : 'none'} (page ${first.page})`)
    }

    // 9 — Block 48: an iPhone inside Facebook cannot add anything to its home
    // screen; the ask says to open Safari and offers the link to carry over.
    {
      const fb = await nudgeOn({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/430.0.0.0;FBDV/iPhone15,2]', seed: SECOND_DAY })
      record('inside Facebook, the ask says "Open this in Safari" and offers a Copy link button',
        fb.shown && fb.inApp === 1 && /Open this in Safari to add it to your home screen/.test(fb.text) && fb.copy === 1 && fb.steps === 0,
        fb.shown ? `"${fb.text.slice(0, 110)}" · copy button ${fb.copy} · steps ${fb.steps}` : `not shown (page ${fb.page})`)
    }

    // 10 — Block 49 (R2): signed out, every Ranch screen is the Dry Creek
    // example (Today left the list in Block 51 — it is the morning page now). A fresh context with no cookies; the network log is the proof
    // that nothing asked for a ranch table — no Supabase REST call and no
    // /api route that reads one. Settings have no example: the sheet opens.
    const RANCH_API = /\/api\/(places|herd|activity|ranch|seen|watchlist|home-county|operation-profile|log|trash|members|invitations|devices|setup|profile|jobs|threads)(\/|\?|$)/
    const HELD_FIPS = '31041'   // Custer County, NE — no other check loads it, so nothing else touches its copy
    let heldShelvedAt = 0
    const anon = () => browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
    {
      const c = await anon()
      const p = await c.newPage()
      const asked: string[] = []
      p.on('request', r => { const u = r.url(); if (/\/rest\/v1\//.test(u) || RANCH_API.test(new URL(u).pathname)) asked.push(new URL(u).pathname) })
      const placeId = exampleFixture.places[0]?.id, eventId = exampleFixture.events.find(e => e.type === 'hay_fed')?.id
      const screens = ['/ranch', '/ranch?tab=ground', '/ranch?tab=record', '/ranch/activity', '/ranch/cattle', '/ranch/hay', '/ranch/work', '/ranch/tally', `/ranch/places/${placeId}`, `/ranch/activity/${eventId}`]
      const faults: string[] = []
      for (const path of screens) {
        const res = await p.goto(path, { waitUntil: 'networkidle' }).catch(() => null)
        const landed = new URL(p.url()).pathname + new URL(p.url()).search
        const banner = await p.locator('[data-audit="example-banner"]').count()
        const status = res?.status() ?? 0
        if (status !== 200 || landed !== path || banner < 1) faults.push(`${path} → ${status} at ${landed}, banner ${banner}`)
      }
      await p.goto('/account', { waitUntil: 'networkidle' }).catch(() => {})
      const gate = await p.locator('[data-audit="sign-in-gate"]').count()
      const sheet = await p.locator('[data-audit="sign-in-sheet"]').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
      if (gate !== 1 || !sheet) faults.push(`/account gate ${gate}, sheet ${sheet}`)
      record('signed out, every Ranch screen is the example ranch — 200, the example banner, and not one ranch-table request on the network log; settings open the sign-in sheet',
        faults.length === 0 && asked.length === 0,
        `${screens.length} screens${faults.length ? ` · ${faults.join(' · ')}` : ''} · ranch requests ${asked.length ? asked.slice(0, 4).join(', ') : 'none'} · account → sheet ${sheet}`)
      await c.close()
    }

    // 11 — Block 49 (R1): signed out, Record is the sign-in sheet, and nothing
    // reaches the outbox. The tally's Save is the same ask.
    {
      const c = await anon()
      const p = await c.newPage()
      await p.goto('/today', { waitUntil: 'domcontentloaded' })
      await p.locator('[data-audit="morning"]').waitFor({ timeout: 15_000 }).catch(() => {})
      const fab = await p.locator('[data-audit="record-fab"]').waitFor({ state: 'visible', timeout: 8_000 }).then(() => true).catch(() => false)
      await p.locator('[data-audit="record-fab"]').click().catch(() => {})
      const sheet = await p.locator('[data-audit="sign-in-sheet"]').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
      const recordSheet = await p.locator('[data-audit="record-sheet"]').count()
      const outbox = await p.evaluate("(function(){ try { return localStorage.getItem('dryline_outbox_v1') } catch (e) { return 'unreadable' } })()") as string | null
      // Swipe the sheet away (tap the dim) and try a save on the count screen.
      await p.keyboard.press('Escape').catch(() => {})
      // The count screen's own path: Start counting → one tap → Finish → "Just record the count" (its Save).
      // Each step is waited for: a tap on a button React has not yet claimed is no tap.
      await p.goto('/ranch/tally', { waitUntil: 'networkidle' })
      await p.locator('[data-audit="tally-begin"]').click().catch(() => {})
      await p.locator('[data-audit="tally-counting"]').waitFor({ timeout: 8_000 }).catch(() => {})
      await p.locator('[data-audit="tally-buttons"] button').first().click().catch(() => {})
      await p.waitForTimeout(300)
      await p.locator('[data-audit="tally-finish-open"]').click().catch(() => {})
      await p.getByRole('button', { name: 'Just record the count' }).waitFor({ timeout: 8_000 }).catch(() => {})
      await p.getByRole('button', { name: 'Just record the count' }).click().catch(() => {})
      const tallySheet = await p.locator('[data-audit="sign-in-sheet"]').waitFor({ state: 'visible', timeout: 6_000 }).then(() => true).catch(() => false)
      const outbox2 = await p.evaluate("(function(){ try { return localStorage.getItem('dryline_outbox_v1') } catch (e) { return 'unreadable' } })()") as string | null
      const empty = (v: string | null) => v == null || v === '[]'
      record('signed out, Record and a count\'s Save open the sign-in sheet and the outbox stays empty',
        fab && sheet && recordSheet === 0 && empty(outbox) && tallySheet && empty(outbox2),
        `Record pill ${fab} · sheet on Record ${sheet} · record sheet ${recordSheet} · sheet on Save ${tallySheet} · outbox ${empty(outbox2) ? 'empty' : (outbox2 ?? '').slice(0, 40)}`)
      await c.close()
    }

    // 12 — Block 49: signed in, nothing of the example or the teasers shows.
    // (Byte-for-byte against the previous deploy cannot be read from one run;
    // this reads that the signed-in landmarks stand and no example piece does.)
    {
      const faults: string[] = []
      // This fixture ranch has no home county, so Markets and Weather are read on a county asked for.
      for (const [path, landmark] of [['/today', 'main [data-audit="morning-top"]'], ['/ranch', '[data-audit="ranch-cattle"]'], ['/markets?fips=30069', '[data-audit="markets-title"]'], ['/weather?fips=30069', '[data-audit="weather-title"]']] as const) {
        await page.goto(path, { waitUntil: 'domcontentloaded' })
        const ok = await page.locator(landmark).first().waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
        const example = await page.locator('[data-audit="example-banner"], [data-audit="example-today"], [data-audit^="locked-"], [data-audit="sign-in-gate"]').count()
        if (!ok || example > 0) faults.push(`${path}: landmark ${ok}, example pieces ${example}`)
      }
      record('signed in, Today, Ranch, Markets and Weather stand as before — their landmarks painted, no example banner, no teaser', faults.length === 0, faults.length ? faults.join(' · ') : 'four screens, nothing of the example')
    }

    // 13 — Block 49 (R1): signed out, Markets and Weather are real pages on the
    // county the phone remembers (the cookie the picker writes), at 320 and 390,
    // with the one teaser standing where the ranch's own numbers would be.
    {
      const faults: string[] = [], gaps: string[] = []
      for (const width of [320, 390]) {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        await c.addCookies([{ name: 'dryline_county', value: '30069', url: BASE }])
        const p = await c.newPage()
        await p.goto('/markets', { waitUntil: 'domcontentloaded' })
        const mTitle = await p.locator('[data-audit="markets-title"]').waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
        const mBody = await p.locator('[data-audit="price-history-section"], [data-audit="reported-sale"], [data-audit="locked-markets-bunches"]').first().waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
        const mTeaser = await p.locator('[data-audit="locked-markets-bunches"]').count()
        const mOverflow = await p.evaluate('document.documentElement.scrollWidth - window.innerWidth') as number
        await p.goto('/weather', { waitUntil: 'domcontentloaded' })
        const wTitle = await p.locator('[data-audit="weather-title"]').waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
        const wBody = await p.locator('[data-audit="weather-forecast"], [data-audit="weather-estimate"]').first().waitFor({ timeout: 25_000 }).then(() => true).catch(() => false)
        const wTeaser = await p.locator('[data-audit="locked-weather-places"]').count()
        const wOverflow = await p.evaluate('document.documentElement.scrollWidth - window.innerWidth') as number
        const wText = ((await p.locator('[data-audit="weather-title"]').innerText().catch(() => '')) ?? '')
        if (!mTitle || !mBody || mTeaser !== 1 || mOverflow > 0) faults.push(`${width} markets: title ${mTitle} body ${mBody} teaser ${mTeaser} overflow ${mOverflow}`)
        if (!wTitle || !wBody || wTeaser !== 1 || !/Petroleum/.test(wText)) faults.push(`${width} weather: title ${wTitle} (${wText.slice(0, 40)}) body ${wBody} teaser ${wTeaser}`)
        // Block 64: this was a standing gap — at 320 the rainfall chart's readout reached 2 px past the
        // screen. The readout is held to the screen now, so sideways scroll on Weather is a fault.
        await p.locator('[data-audit="rain-history"] .recharts-surface').first().waitFor({ timeout: 15_000 }).catch(() => {})
        const wAfterChart = await p.evaluate('document.documentElement.scrollWidth - window.innerWidth') as number
        if (wOverflow > 0 || wAfterChart > 0) faults.push(`${width} weather scrolls sideways ${Math.max(wOverflow, wAfterChart)}px`)
        await c.close()
      }
      record('signed out, Markets and Weather render real content at 320 and 390 on the remembered county, each with its one teaser, and no sideways scroll', faults.length === 0, `${faults.length ? faults.join(' · ') : 'both widths · Petroleum County · teasers 1 and 1'}${gaps.length ? ` · GAP: ${gaps.join(', ')}` : ''}`)
    }

    // 15 — Block 51: the morning page is the front door. A FRESH signed-out
    // phone — no cookie, no storage — on /start. Identity first: the page must
    // be the morning page and must say which step gave it a county; then the
    // painted text. The county here comes from Vercel's IP headers for THIS
    // machine's address, which is the only way a suite can exercise step 3.
    {
      const faults: string[] = [], gaps: string[] = []
      // Block 54b: something that names no language is given the crawler's
      // fixed county — and a headless browser names none. The person here is a
      // phone the way a phone is: its own user agent and a language.
      const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: IPHONE_UA, locale: 'en-US', serviceWorkers: 'block', extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
      const p = await c.newPage()
      await p.goto('/start?source=pwa', { waitUntil: 'domcontentloaded' })
      const isMorning = await p.locator('[data-audit="morning"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
      const landed = new URL(p.url()).pathname
      const source = (await p.locator('[data-audit="morning"]').getAttribute('data-county-source').catch(() => null)) ?? 'none'
      // Painted, not source: the temperature as the page shows it, and a price row.
      await p.locator('[data-audit="morning-now-temp"]').waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
      const temp = ((await p.locator('[data-audit="morning-now-temp"]').innerText().catch(() => '')) ?? '').trim()
      await p.locator('[data-audit="morning-cattle"]').waitFor({ state: 'visible', timeout: 20_000 }).catch(() => {})
      const saleStatus = (await p.locator('[data-audit="morning-cattle"]').getAttribute('data-status').catch(() => null)) ?? 'missing'
      const price = ((await p.locator('[data-audit="morning-prices"] li').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      const barn = ((await p.locator('[data-audit="morning-barn"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      const report = await p.locator('[data-audit="morning-cattle"] [data-audit="report-link"]').count()
      const noSale = ((await p.locator('[data-audit="morning-cattle-none"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      const control = ((await p.locator('[data-audit="morning-county-button"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      const body = ((await p.locator('body').innerText().catch(() => '')) ?? '')
      const headlines = await p.locator('[data-audit="morning-news-row"]').count()
      const example = await p.locator('[data-audit="example-banner"]').count()
      if (!isMorning || landed !== '/today') faults.push(`/start landed on ${landed}, morning page ${isMorning}`)
      if (source === 'none') faults.push('no county could be worked out for this machine (no remembered county, no IP location)')
      if (!/^-?\d+°$/.test(temp)) faults.push(`no temperature painted ("${temp}")`)
      // A barn with no recent sale is an honest state, not a price: named, never passed off as one.
      if (saleStatus === 'ok') { if (!/\$\d/.test(price) || !barn || report !== 1) faults.push(`cattle: price "${price.slice(0, 40)}" barn "${barn}" report links ${report}`) }
      else if (noSale) gaps.push(`no cattle price to show for this county right now (${saleStatus}: "${noSale.slice(0, 60)}")`)
      else faults.push(`cattle section ${saleStatus} with no line`)
      if (/Select a county to begin/.test(body)) faults.push('"Select a county to begin" is on the page')
      if (!/Keep your own record/.test(body)) faults.push('no "Keep your own record" line')
      if (example > 0) faults.push('the example ranch is still on signed-out Today')
      record('the morning page: a fresh signed-out phone on /start sees a temperature and a cattle price with no tap, and never "Select a county to begin"',
        faults.length === 0, `${faults.length ? faults.join(' · ') : `county by ${source} ("${control}") · ${temp} · ${barn} · ${price.slice(0, 44)} · ${headlines} headlines`}${gaps.length ? ` · GAP: ${gaps.join(', ')}` : ''}`)

      // ── Block 54b (ruling 2): crawlers do not get an IP guess ────────────────
      // Fetched the way a link-preview fetcher and a monitor fetch it: no
      // cookie, no ?fips=. Identity first — the response must be the morning
      // page — then which step gave it a county, and the county it is LABELLED
      // as. A crawler with ?fips= gets that county; the person above did not
      // get the crawler's.
      {
        const by: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}
        const read = async (path: string, headers: Record<string, string>) => {
          const res = await fetch(`${BASE}${path}`, { headers: { ...by, ...headers } })
          const html = await res.text()
          const attr = (re: RegExp) => (re.exec(html) ?? ['', ''])[1]
          return {
            status: res.status, morning: /data-audit="morning"/.test(html),
            source: attr(/data-audit="morning"[^>]*data-county-source="([^"]*)"/), fips: attr(/data-audit="morning-public"[^>]*data-fips="([^"]*)"/),
            label: attr(/aria-label="([^"]*)"[^>]*data-audit="morning-county-button"/).replace(/&#x27;|&#39;/g, "'"),
          }
        }
        const preview = await read('/', { 'user-agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' })
        const monitor = await read('/', { 'user-agent': 'Mozilla/5.0 (compatible; StatusCheck/2.0)' })   // names nothing a list knows; no browser's Accept-Language (this fetch sends "*")
        const asked = await read('/?fips=48375', { 'user-agent': 'facebookexternalhit/1.1' })
        const fixed = (r: typeof preview) => r.status === 200 && r.morning && r.source === 'crawler' && r.fips === '30069' && /^Petroleum County, MT\./.test(r.label)
        const say = (r: typeof preview) => r.morning ? `${r.source} → ${r.fips} "${r.label.slice(0, 40)}"` : `status ${r.status}, not the morning page — nothing read`
        record('54b (ruling 2): a link-preview fetcher and a monitor with no county get Petroleum County, labelled as itself — never an IP guess; with ?fips= a crawler gets that county; a person is not given the crawler\'s',
          fixed(preview) && fixed(monitor) && asked.morning && asked.source === 'asked' && asked.fips === '48375' && source !== 'crawler' && source !== 'none',
          `preview fetcher: ${say(preview)} · monitor: ${say(monitor)} · crawler with ?fips=48375: ${say(asked)} · the phone above: ${source}`)
      }

      // ── Block 54b (ruling 1), first half: put a forecast copy on the shelf ────
      // The second half is at the end of the run, once this copy has had time
      // to go stale under a five-second hold (previews only honour the header).
      {
        const hc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: { ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}), 'x-held-hold-s': '5' } })
        const hp = await hc.newPage()
        await hp.goto(`/?fips=${HELD_FIPS}`, { waitUntil: 'domcontentloaded' })
        await hp.locator('[data-audit="morning-now-temp"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
        heldShelvedAt = Date.now()
        await hc.close()
      }

      // / is the same page; /pilot is the landing that used to be /.
      await p.goto('/', { waitUntil: 'domcontentloaded' })
      const homeMorning = await p.locator('[data-audit="morning"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
      const homeTemp = await p.locator('[data-audit="morning-now-temp"]').waitFor({ state: 'visible', timeout: 20_000 }).then(() => true).catch(() => false)
      await p.locator('[data-audit="morning-own-record"] a').click().catch(() => {})
      await p.waitForURL(u => u.pathname === '/pilot', { timeout: 15_000 }).catch(() => {})
      const pilotPath = new URL(p.url()).pathname
      // Block 53 (ruling 2): /pilot says what it is, with one button. Read as
      // painted: the headline, the three lines, the price line word for word,
      // ONE button to sign-up, one quiet link to the county page, one picture —
      // and none of what was deleted.
      const pilotH1 = ((await p.locator('main h1').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
      const pilotText = ((await p.locator('main').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      const links = await p.evaluate(`(function(){ return Array.from(document.querySelectorAll('main a[href], main button')).map(function(a){ var b = a.getBoundingClientRect(); return { text: (a.innerText||'').replace(/\\s+/g,' ').trim(), href: a.getAttribute('href') || '', h: Math.round(b.height), bottom: Math.round(b.bottom) }; }); })()`) as { text: string; href: string; h: number; bottom: number }[]
      const imgs = await p.locator('main img').count()
      // Block 74 (ruling 3): the price is said ($99 a year, everyone on the place, never per head), the
      // promise is said (stop any time, keep reading, get a copy), and it is "No hardware to buy".
      const PRICE = "Free while we're getting started. $99 a year after that. Everyone on the place included. Never per head."
      const STOP = 'Stop any time. You can still read your records and get a copy.'
      const LINES = ['The record of your whole outfit — hay, cattle, ground, rain — that everyone on the place can see.', 'Works with no signal. Sends itself when you get back to service.', 'Nothing goes on your cows. No hardware to buy.']
      const pilotDesc = (await p.locator('head meta[name="description"]').getAttribute('content').catch(() => null)) ?? ''
      const straight = (t: string) => t.replace(/[‘’]/g, "'")
      const pf: string[] = []
      if (pilotPath !== '/pilot') pf.push(`landed on ${pilotPath}`)
      if (straight(pilotH1) !== 'Your ranch, on the record.') pf.push(`headline "${pilotH1.slice(0, 50)}"`)
      for (const l of LINES) if (!straight(pilotText).includes(l)) pf.push(`missing line "${l.slice(0, 32)}…"`)
      if (!straight(pilotText).includes(PRICE)) pf.push('the price line is not there word for word')
      if (!straight(pilotText).includes(STOP)) pf.push('the stop-any-time line is not there word for word')
      if (/nothing to buy|flat price/i.test(pilotText + ' ' + pilotDesc)) pf.push('still says "Nothing to buy" or "flat price" on the page or in its description')
      if (!/No hardware to buy/.test(pilotDesc) || !/\$99 a year/.test(pilotDesc)) pf.push(`the page description does not match: "${pilotDesc.slice(0, 80)}"`)
      const tryIt = links.filter(l => l.text === 'Try it')
      if (tryIt.length !== 1 || tryIt[0].href !== '/signin?mode=signup' || tryIt[0].h < 48 || tryIt[0].bottom > 844) pf.push(`Try it: ${tryIt.map(l => `${l.href} ${l.h}px bottom ${l.bottom}`).join(', ') || 'not painted'}`)
      const county = links.filter(l => straight(l.text) === "Check your county's drought and programs")
      if (county.length !== 1 || !county[0].href.startsWith('/dashboard')) pf.push(`county link: ${county.map(l => l.href).join(', ') || 'not painted'}`)
      // Block 67 (PK's order): one more line under Try it, to the free hay tool. Three controls, and no fourth.
      const hayTool = links.filter(l => l.text === 'see how long your hay will last')
      if (hayTool.length !== 1 || hayTool[0].href !== '/runout') pf.push(`hay tool link: ${hayTool.map(l => l.href).join(', ') || 'not painted'}`)
      if (links.length !== 3) pf.push(`${links.length} controls on the page, not three (${links.map(l => l.text).join(' | ')})`)
      if (imgs !== 1) pf.push(`${imgs} pictures`)
      await p.waitForTimeout(1_500)   // the pill waits for the session to be known
      const pill = await p.locator('[data-audit="record-fab"]').count()
      if (pill) pf.push('the Record pill floats over the page — a second button')
      const gone = ['winter pilot', 'Billing', 'What works today', 'built yet', 'latest reference', 'Join the'].filter(w => new RegExp(w, 'i').test(pilotText))
      if (gone.length) pf.push(`still says: ${gone.join(', ')}`)
      record('/ signed out is the morning page, and "Keep your own record" opens /pilot: what it is in three lines, the price line ($99 a year, everyone on the place), stop any time, "No hardware to buy" and never "Nothing to buy", one Try it button to sign-up inside the first screen, one county link',
        homeMorning && homeTemp && pf.length === 0,
        `/ morning ${homeMorning}, temperature ${homeTemp} · ${pf.length ? pf.join(' · ') : `${pilotPath}: "${pilotH1}" · Try it → ${tryIt[0]?.href} ${tryIt[0]?.h}px · ${links.length} controls · ${imgs} picture`}`)
      // Try it opens the form already on "Create your account"; the county
      // banner's button goes to the same sign-up.
      await p.getByRole('link', { name: 'Try it', exact: true }).click().catch(() => {})
      await p.waitForURL(u => u.pathname === '/signin', { timeout: 15_000 }).catch(() => {})
      const create = await p.getByText('Create your account').first().waitFor({ timeout: 15_000 }).then(() => true).catch(() => false)
      await p.evaluate("(function(){ try { localStorage.removeItem('dryline_county_banner_seen') } catch (e) {} })()").catch(() => {})
      await p.goto('/dashboard?fips=30027', { waitUntil: 'domcontentloaded' }).catch(() => {})
      const banner = await p.locator('[data-audit="banner-start"]').first().waitFor({ timeout: 20_000 }).then(() => p.locator('[data-audit="banner-start"]').first().getAttribute('href')).catch(() => null)
      record('Try it opens sign-up on "Create your account", and the county banner\'s "Start your ranch record" goes to the same sign-up',
        create && banner === '/signin?mode=signup', `Create your account ${create} · banner → ${banner ?? 'not painted'}`)
      await c.close()

      // No sideways scroll at 320 and 390, and the weather block and the first
      // cattle row inside the first screen at 390 (above the tab bar).
      const wide: string[] = []
      for (const width of [320, 390]) {
        const wc = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, extraHTTPHeaders: BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {} })
        const wp = await wc.newPage()
        await wp.goto('/', { waitUntil: 'domcontentloaded' })
        await wp.locator('[data-audit="morning-news"]').waitFor({ timeout: 25_000 }).catch(() => {})
        const m = await wp.evaluate(`(function(){
          var b = function(sel){ var e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().bottom) : null; };
          var bar = document.querySelector('[data-audit="bottom-bar"]');
          return { over: document.documentElement.scrollWidth - window.innerWidth, weather: b('[data-audit="morning-weather"]'), row: b('[data-audit="morning-prices"] li'), bar: bar ? Math.round(bar.getBoundingClientRect().top) : window.innerHeight };
        })()`) as { over: number; weather: number | null; row: number | null; bar: number }
        if (m.over > 0) wide.push(`${width}: sideways ${m.over}px`)
        if (m.weather == null) wide.push(`${width}: no weather block`)
        if (width === 390 && saleStatus === 'ok' && (m.row == null || m.row > m.bar)) wide.push(`390: first cattle row ends at ${m.row}, the tab bar starts at ${m.bar}`)
        if (width === 390 && m.weather != null && m.weather > m.bar) wide.push(`390: weather ends at ${m.weather}, the tab bar starts at ${m.bar}`)
        await wc.close()
      }
      record('the morning page does not scroll sideways at 320 or 390, and at 390 the weather block and the first cattle row are on the first screen', wide.length === 0, wide.length ? wide.join(' · ') : 'both widths')

      // The whole signed-out response, start to last byte, three times. The
      // middle one decides: the first can be the only cold read of the day.
      const bypass: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS } : {}
      const times: number[] = []
      let okPage = true
      for (let i = 0; i < 3; i++) {
        const t = Date.now()
        const r = await fetch(`${BASE}/today`, { headers: bypass, redirect: 'manual' })
        const html = await r.text()
        times.push(Date.now() - t)
        if (r.status !== 200 || !/data-audit="morning-now-temp"/.test(html)) okPage = false
      }
      const mid = [...times].sort((a, b) => a - b)[1]
      // Block 51b: the public reads are held per county, so a warm page is the
      // shell plus four held copies. 0.9 s is the ceiling — the target is under
      // 0.6 s warm, and the rest is headroom for a preview's colder functions.
      record('the signed-out morning page answers in full in under 0.9 s, with its temperature in the response itself', okPage && mid < 900, `${times.map(t => `${(t / 1000).toFixed(2)} s`).join(' · ')} (middle ${(mid / 1000).toFixed(2)} s)${okPage ? '' : ' · a response was not the morning page with a temperature in it'}`)
    }

    // 16 — Block 51: signed in, Your place is the first section on Today and
    // shows bales on hand. Read on the Test Ranch — it has a hay count behind
    // it, which this run's own fixture ranch does not — as its hand, and
    // nothing is written. Identity first: the header must name the Test Ranch.
    {
      const tc = await anon()
      const tp = await tc.newPage()
      const tl = await admin.auth.admin.generateLink({ type: 'magiclink', email: 'kiehl.preston+testhand@gmail.com' })
      const th = tl.data?.properties?.hashed_token
      await tp.goto(`/auth/callback?token_hash=${th}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await tp.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      await tp.goto('/today', { waitUntil: 'domcontentloaded' })
      const ranch = ((await tp.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => tp.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
      await tp.locator('[data-audit="morning-place"]').waitFor({ timeout: 25_000 }).catch(() => {})
      const first = await tp.evaluate(`(function(){ var s = document.querySelector('main section'); return s ? s.getAttribute('data-audit') : null; })()`) as string | null
      const onHand = ((await tp.locator('[data-audit="place-on-hand"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      await tp.locator('[data-audit="morning-news"]').waitFor({ timeout: 25_000 }).catch(() => {})   // the three stream in; count them once the last has landed
      const publicBoxes = await tp.locator('[data-audit="morning-weather"], [data-audit="morning-cattle"], [data-audit="morning-news"]').count()
      record('signed in on the Test Ranch, Your place is the first section on Today and shows bales on hand, with weather, cattle and news below it',
        /Test Ranch/i.test(ranch) && first === 'morning-place' && /^[\d,]+ bales? on hand/.test(onHand) && publicBoxes === 3,
        /Test Ranch/i.test(ranch) ? `first section ${first} · "${onHand.slice(0, 50)}" · public sections ${publicBoxes}` : `could not confirm the Test Ranch (header says "${ranch}") — nothing read`)
      // 17 — Block 51b (ruling 2): news once. Identity first: this Today must be
      // on the ranch's HOME county (the header control's source), or the check
      // is not looking at the case it is about.
      const src = (await tp.locator('[data-audit="morning-top"]').getAttribute('data-county-source').catch(() => null)) ?? 'missing'
      await tp.locator('[data-audit="morning-news"]').waitFor({ timeout: 25_000 }).catch(() => {})
      await tp.evaluate('window.scrollTo(0, document.body.scrollHeight)').catch(() => {})
      await tp.waitForTimeout(2_500)   // the old card was a client fetch; give one that should not exist time to appear
      const newsTop = await tp.locator('[data-audit="morning-news"]').count()
      const newsOld = await tp.locator('[data-audit="today-headlines"], [data-audit="news-hook"]').count()
      record('signed in on Today with a home county, the headlines are on the page exactly once',
        /Test Ranch/i.test(ranch) && src === 'home' && newsTop === 1 && newsOld === 0,
        /Test Ranch/i.test(ranch) && src === 'home' ? `News section ${newsTop} · old Headlines card ${newsOld}` : `could not confirm a signed-in Today on a home county (ranch "${ranch}", county by ${src}) — nothing read`)
      await tc.close()
    }

    // 18 — Block 52: Today is five things, and nothing that left it is walled
    // off. Read as the Test Ranch's OWNER, and nothing is written. Identity
    // first on every page: the header names the Test Ranch, and each read says
    // which page it landed on. A tap is a real click on the control a person
    // would use; the count of taps starts on the tab itself.
    {
      const oc = await anon()
      const op = await oc.newPage()
      const ol = await admin.auth.admin.generateLink({ type: 'magiclink', email: 'kiehl.preston+testranch@gmail.com' })
      const ownerId = ol.data?.user?.id ?? ''
      await op.goto(`/auth/callback?token_hash=${ol.data?.properties?.hashed_token}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await op.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      await op.goto('/today', { waitUntil: 'domcontentloaded' })
      const ranch = ((await op.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => op.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
      const isTest = /Test Ranch/i.test(ranch)
      const cant = `could not confirm the Test Ranch's owner (header says "${ranch}") — nothing read`
      const text = async (sel: string) => ((await op.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
      const at = () => new URL(op.url()).pathname + new URL(op.url()).search
      // What the database says this ranch has, so an absent door is told from a missing one.
      const { data: mem } = await admin.from('ranch_members').select('ranch_id').eq('user_id', ownerId).limit(1)
      const testRanchId = (mem?.[0] as { ranch_id?: string } | undefined)?.ranch_id ?? ''
      const { count: jobCount } = testRanchId ? await admin.from('jobs').select('id', { count: 'exact', head: true }).eq('ranch_id', testRanchId) : { count: null }

      // (a) Today itself: the five things, none of what left, at most one money line.
      await op.locator('[data-audit="morning-place"]').waitFor({ timeout: 25_000 }).catch(() => {})
      await op.locator('[data-audit="morning-news"]').waitFor({ timeout: 25_000 }).catch(() => {})
      await op.locator('[data-audit="morning-prices"] li, [data-audit="morning-cattle-none"]').first().waitFor({ timeout: 25_000 }).catch(() => {})
      await op.waitForTimeout(1_500)   // the cards that left streamed in late; give one that should not exist time to appear
      const order = await op.evaluate(`(function(){
        var y = function(sel){ var e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().top + window.scrollY) : -1 };
        return { place: y('[data-audit="morning-place"]'), repeat: y('[data-audit="repeat-row"]'), weather: y('[data-audit="morning-weather"]'), cattle: y('[data-audit="morning-cattle"]'), news: y('[data-audit="morning-news"]') };
      })()`) as { place: number; repeat: number; weather: number; cattle: number; news: number }
      const gone: Record<string, number> = {
        map: await op.locator('[data-audit="ranch-map"], [data-audit="ranch-map-hold"]').count(),
        'weather strip': await op.locator('[data-audit="weather-strip"], [data-audit="weather-strip-hold"]').count(),
        'since you checked': await op.locator('[data-audit="since-row"], [data-audit="since-empty"]').count(),
        'ledger tabs': await op.locator('main [role="tablist"][aria-label="Ledgers"]').count(),
        'hay card': await op.locator('[data-audit="hay-details"]').count(),
        'program cards': await op.locator('[data-audit="program-alerts"]').count(),
        'device card': await op.locator('[data-audit="needs-attention-devices"]').count(),
        'headlines card': await op.locator('[data-audit="today-headlines"]').count(),
        'operation line': await op.locator('[data-testid="operation-line"]').count(),
      }
      const stillThere = Object.entries(gone).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`)
      const moneyLines = await op.locator('[data-audit="today-money-line"]').count()
      const moneyText = moneyLines ? await text('[data-audit="today-money-line"]') : ''
      const moneyKind = moneyLines ? await op.locator('[data-audit="today-money-line"]').first().getAttribute('data-kind') : null
      const fab = await op.locator('[data-audit="record-fab"]').count()
      const inOrder = order.place >= 0 && order.weather > order.place && order.cattle > order.weather && order.news > order.cattle && (order.repeat < 0 || (order.repeat > order.place && order.repeat < order.weather))
      record('52 (ruling 1): signed-in Today is your place, the repeat feeding under it, weather, cattle, news and Record — none of the cards that left, and at most one money line',
        isTest && at() === '/today' && inOrder && stillThere.length === 0 && moneyLines <= 1 && fab === 1,
        isTest ? `page ${at()} · place y=${order.place} · repeat y=${order.repeat < 0 ? 'none (no feeding to repeat)' : order.repeat} · weather y=${order.weather} · cattle y=${order.cattle} · news y=${order.news} · Record pill ${fab} · still on Today: ${stillThere.join(', ') || 'nothing'} · money line ${moneyLines ? `"${moneyText.slice(0, 70)}"` : 'none (nothing due inside 30 days, no change unseen)'}` : cant)

      // (b) One screen: at 390 × 844 the place, the weather and the first cattle
      // row all end within one screenful of scrolling — the bottom of the second
      // screen, above the tab bar.
      const fold = await op.evaluate(`(function(){
        var b = function(sel){ var e = document.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().bottom + window.scrollY) : null };
        var bar = document.querySelector('[data-audit="bottom-bar"]');
        var visible = bar ? Math.round(bar.getBoundingClientRect().top) : window.innerHeight;
        return { width: window.innerWidth, visible: visible, place: b('[data-audit="morning-place"]'), weather: b('[data-audit="morning-weather"]'), row: b('[data-audit="morning-prices"] li'), cattle: b('[data-audit="morning-cattle"]') };
      })()`) as { width: number; visible: number; place: number | null; weather: number | null; row: number | null; cattle: number | null }
      const limit = fold.visible * 2
      const saleRow = fold.row ?? fold.cattle   // no sale to report is the cattle section's own honest line
      record('52 (ruling 2): at 390, signed-in Today shows the place, the weather and the first cattle row within one screen of scrolling',
        isTest && fold.width === 390 && fold.place != null && fold.weather != null && saleRow != null && fold.place <= limit && fold.weather <= limit && saleRow <= limit,
        isTest ? `width ${fold.width} · one screen is ${fold.visible}px above the tab bar, so the limit is ${limit} · place ends ${fold.place} · weather ends ${fold.weather} · ${fold.row != null ? 'first cattle row' : 'cattle section (no sale row to read)'} ends ${saleRow}` : cant)

      // (c) Reachability. Each entry: where it starts, the taps, what must be painted.
      const reach: string[] = [], walled: string[] = [], gaps: string[] = []
      const tap = async (sel: string) => { const l = op.locator(sel).first(); await l.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {}); return l.click({ timeout: 8_000 }).then(() => true).catch(() => false) }
      const shown = (sel: string, ms = 20_000) => op.locator(sel).first().waitFor({ state: 'visible', timeout: ms }).then(() => true).catch(() => false)
      const startRanch = async () => { await op.goto('/ranch', { waitUntil: 'domcontentloaded' }); return shown('[data-audit="ranch-tabs"]') }

      // Hay card ← Today's bales number (1 tap), and ← Ranch › hay number › Hay (2 taps).
      await op.goto('/today', { waitUntil: 'domcontentloaded' })
      const t1 = await tap('[data-audit="place-on-hand-link"]')
      await op.waitForURL(u => u.pathname === '/ranch/hay', { timeout: 15_000 }).catch(() => {})
      await shown('[data-audit="hay-details"]')
      const hayFromToday = await text('main')
      if (t1 && at() === '/ranch/hay' && /[\d,]+\s+bales? on hand/.test(hayFromToday)) reach.push('hay ← Today\'s bales number, 1 tap'); else walled.push(`hay from Today's bales number: tap ${t1}, landed ${at()}, "${hayFromToday.slice(0, 50)}"`)
      if (await startRanch()) {
        const a = await tap('[data-audit="ranch-number-hay-open"]'), b = await tap('[data-audit="ranch-number-hay-link"]')
        await op.waitForURL(u => u.pathname === '/ranch/hay', { timeout: 15_000 }).catch(() => {})
        await shown('[data-audit="hay-details"]')
        const hay = await text('main')
        if (a && b && at() === '/ranch/hay' && /[\d,]+\s+bales? on hand/.test(hay)) reach.push('hay ← Ranch › bales number › Hay, 2 taps'); else walled.push(`hay from Ranch: taps ${a}/${b}, landed ${at()}, "${hay.slice(0, 50)}"`)
      } else walled.push('Ranch did not paint its tabs')

      // The map, its one line and the day's weather strip ← Ranch › Ground (1 tap).
      if (await startRanch()) {
        const a = await tap('[data-audit="ranch-tile"][data-tile="ground"]')
        const map = await shown('[data-audit="ranch-map"]', 30_000)
        const line = await text('[data-audit="ranch-map-line"]')
        const drawn = await op.locator('[data-audit="ranch-map-places"] button').count()
        const painted = drawn === 0 ? true : await shown('[data-audit="ranch-map"] .leaflet-container', 30_000)
        if (a && map && /\d+ bunch(es)? placed/.test(line) && painted) reach.push(`map ← Ranch › Ground, 1 tap ("${line}", ${drawn} drawn)`); else walled.push(`map on Ranch › Ground: tap ${a}, map ${map}, line "${line}", ${drawn} drawn, painted ${painted}`)
        const strip = await shown('[data-audit="weather-strip"]', 30_000)
        const high = await text('[data-audit="weather-high"]')
        if (strip && high) reach.push(`weather strip ← Ranch › Ground, 1 tap (high ${high})`); else walled.push(`weather strip on Ranch › Ground: ${strip}, high "${high}"`)
      }

      // Since you last checked, and the doors to Hay and machine work ← Ranch › The record (1 tap).
      if (await startRanch()) {
        const a = await tap('[data-audit="ranch-tile"][data-tile="record"]')
        const since = await shown('[data-audit="ranch-since"] [data-audit="since-row"], [data-audit="ranch-since"] [data-audit="since-empty"]')
        const sinceText = await text('[data-audit="ranch-since"]')
        if (a && since && /Recorded since you checked/i.test(sinceText)) reach.push('since you last checked ← Ranch › The record, 1 tap'); else walled.push(`since you checked on Ranch › The record: tap ${a}, card ${since}, "${sinceText.slice(0, 50)}"`)
        const recorded = await op.locator('[data-audit="ranch-record-list"], [data-audit="ranch-quiet"]').count()
        if (recorded > 0) reach.push('recently recorded ← Ranch › The record, 1 tap'); else walled.push('the record list is not on Ranch › The record')
        const hayDoor = await op.locator('[data-audit="ranch-hay-link"]').count()
        if (hayDoor !== 1) walled.push(`the Hay door on Ranch › The record: ${hayDoor}`)
        // Jobs and season totals: only for a ranch with sessions behind them.
        const workDoor = await op.locator('[data-audit="ranch-work-link"]').count()
        if ((jobCount ?? 0) > 0) {
          const b = await tap('[data-audit="ranch-work-link"]')
          await op.waitForURL(u => u.pathname === '/ranch/work' || u.search.includes('source=machine'), { timeout: 15_000 }).catch(() => {})
          const body = await shown('[data-audit="work-list"], [data-audit="machine-activity"]')
          const season = await text('[data-audit="work-season"]')
          if (workDoor === 1 && b && body) reach.push(`jobs ← Ranch › The record › Machine work, 2 taps (${at()}${season ? `, season "${season.slice(0, 40)}"` : ''})`); else walled.push(`machine work from Ranch: door ${workDoor}, tap ${b}, landed ${at()}, list ${body}`)
        } else if (jobCount === 0) {
          if (workDoor !== 0) walled.push(`a Machine work door (${workDoor}) on a ranch with no sessions`)
          gaps.push('today\'s jobs and season totals: the Test Ranch has no machine sessions, so there is nothing to reach and its Ranch shows no door — not read here')
        } else gaps.push('could not count the Test Ranch\'s machine sessions — jobs not read')
      }

      // Device attention: on Ranch, and only when a device missed a known check-in.
      await startRanch()
      const deviceCards = await op.locator('[data-audit="needs-attention-devices"]').count()
      gaps.push(`device attention: no device type has a check-in cadence yet, so no card can exist anywhere (Ranch shows ${deviceCards}) — not read here`)

      // Drought, LFP, deadlines, program changes ← Weather › Programs (1 tap).
      await op.goto('/weather', { waitUntil: 'domcontentloaded' })
      const wTitle = await shown('[data-audit="weather-title"]', 25_000)
      const a = await tap('[data-audit="programs-link"]')
      await op.waitForURL(u => u.pathname === '/weather/programs', { timeout: 15_000 }).catch(() => {})
      const pTitle = await shown('[data-audit="programs-title"]', 25_000)
      await op.waitForTimeout(2_500)   // the LFP card streams
      const cards = await text('[data-audit="programs-cards"]')
      const changeCards = await op.locator('[data-audit="programs-cards"] [data-audit="program-alerts"]').count()
      if (wTitle && a && pTitle && at().startsWith('/weather/programs') && /LFP|drought|D[0-4]/i.test(cards) && cards.length > 40) reach.push(`drought, LFP and deadlines ← Weather › Programs, 1 tap (${cards.length} characters of cards)`); else walled.push(`programs: Weather ${wTitle}, tap ${a}, landed ${at()}, title ${pTitle}, cards "${cards.slice(0, 60)}"`)
      // A change the Today line names must be on the page the line opens.
      if (moneyKind && moneyKind !== 'deadline' && changeCards === 0) walled.push(`Today's line says "${moneyText.slice(0, 50)}" and Programs has no change card`)
      if (!moneyLines) gaps.push('the money line and the program change cards: nothing is due inside 30 days and no change is unseen on the Test Ranch today — neither painted, not read here')

      record('52 (ruling 2): every section that left Today is reached from the Ranch or Weather tab in two taps or fewer and paints content there',
        isTest && walled.length === 0 && reach.length >= 6,
        isTest ? `${walled.length ? `WALLED OFF: ${walled.join(' · ')} · ` : ''}reached: ${reach.join(' · ')}${gaps.length ? ` · GAP: ${gaps.join(' · ')}` : ''}` : cant)
      await oc.close()
    }

    // 14 — Block 49 (fold-in 1): the Record feed shortcut opens the feed sheet itself.
    {
      await page.goto('/today?record=hay_fed&source=shortcut', { waitUntil: 'domcontentloaded' })
      const up = await page.locator('[data-audit="record-sheet"]').waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
      // The feed sheet's Save reads "Loading bunches…" until the lots arrive, then "Record feeding".
      await page.getByRole('button', { name: 'Record feeding', exact: true }).waitFor({ timeout: 15_000 }).catch(() => {})
      const feed = await page.getByRole('button', { name: 'Record feeding', exact: true }).count()
      const cleaned = new URL(page.url()).search
      record('the Record feed shortcut opens the feed sheet directly (?record=hay_fed), and the address is cleaned', up && feed === 1 && cleaned === '', `sheet ${up} · feed Save ${feed} · search "${cleaned}"`)
      await page.getByRole('button', { name: 'Cancel' }).click().catch(() => {})
      await page.evaluate("(function(){ try { localStorage.removeItem('manual_log_draft_v1') } catch (e) {} })()")
    }

    await inviteWalk()   // Block 62 — defined above so ONLY=62 can run it alone

    // 3 — a record saves and reaches Sent
    await page.goto('/today', { waitUntil: 'domcontentloaded' })
    await page.locator('[data-audit="record-fab"], [data-audit="record-control"]').first().click().catch(() => {})
    await page.getByRole('button', { name: /^Feed hay/ }).click().catch(() => {})
    await page.getByLabel('Hay fed').fill('2')
    await page.getByRole('button', { name: 'Record feeding', exact: true }).click().catch(() => {})
    let strip = ''
    for (let i = 0; i < 60 && !/Sent/.test(strip); i++) {
      strip = ((await page.locator('[role="status"]').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
      if (!/Sent/.test(strip)) await page.waitForTimeout(500)
    }
    record('a feeding saves and reaches Sent', /Sent/.test(strip), `"${strip.slice(0, 70)}"`)

    // 4 — the save words, as painted
    // `data-save-word` marks every place one is drawn — the same read the
    // daily loop makes. Zero painted is a FAIL, never a pass.
    const words = await page.locator('[data-save-word]').evaluateAll(els =>
      els.map(e => ({ text: (e as HTMLElement).innerText.trim(), transform: getComputedStyle(e).textTransform })))
    const wrong = words.filter(w => !FOUR.includes(w.text) || w.transform !== 'none')
    record('every painted save word is one of the four, untransformed',
      words.length > 0 && wrong.length === 0,
      `${words.length} painted · ${wrong.length ? wrong.map(w => `"${w.text}" (${w.transform})`).join(', ') : 'all four, untransformed'}`)

    // ── Block 59 — a box keeps what you type · Today says who fed · one strip ──
    // Identity: this is the fixture owner's own Today (the sign-in check above),
    // and the record sheet named by its own data-audit before a key is pressed.
    {
      const FOCUS = `(function(){ var a = document.activeElement; return a ? (a.getAttribute('data-audit') || a.getAttribute('aria-label') || a.tagName + ' "' + (a.innerText || '').trim().slice(0, 24) + '"') : 'nothing' })()`
      const clearDraft = () => page.evaluate("(function(){ try { localStorage.removeItem('manual_log_draft_v1') } catch (e) {} })()").catch(() => {})
      const openTile = async (tile: string) => {
        await clearDraft()
        await page.goto('/today', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-audit="record-fab"]').first().click({ timeout: 15_000 }).catch(() => {})
        await page.locator(`[data-audit="record-sheet"] [data-audit="tile-${tile}"]`).click({ timeout: 10_000 }).catch(() => {})
        return page.locator('[data-audit="record-sheet"] form').waitFor({ timeout: 8_000 }).then(() => true).catch(() => false)
      }
      // Ruling 1 — Count hay: 2-0-0, one real key at a time.
      {
        const up = await openTile('hay_inventory')
        const box = page.locator('[data-audit="num-on-hand-input"]')
        await box.click({ timeout: 8_000 }).catch(() => {})
        const seen: string[] = []
        for (const k of ['2', '0', '0']) { await page.keyboard.press(k); await page.waitForTimeout(120); seen.push(`${await box.inputValue().catch(() => '?')}@${await page.evaluate(FOCUS)}`) }
        const value = await box.inputValue().catch(() => '')
        const focus = await page.evaluate(FOCUS) as string
        record('59 (ruling 1): on Count hay, the keys 2-0-0 leave "200" in the box and the focus in the box',
          up && value === '200' && focus === 'num-on-hand-input',
          up ? `box "${value}" · focus on ${focus} · key by key: ${seen.join(' → ')}` : 'the Count hay form did not open — nothing typed')
        await page.locator('[data-audit="record-throw-away"]').first().click().catch(() => {})
      }
      // Ruling 1 — cattle work: a ten-word sentence in What.
      {
        const SENTENCE = 'vaccinated the fall cows and poured them at home corral'
        const up = await openTile('cattle_worked')
        const what = page.locator('[data-audit="record-sheet"]').getByLabel('What')
        await what.click({ timeout: 8_000 }).catch(() => {})
        await page.keyboard.type(SENTENCE, { delay: 25 })
        const value = await what.inputValue({ timeout: 3_000 }).catch(() => '(the field is gone)')
        const focused = await what.evaluate(el => el === document.activeElement).catch(() => false)
        record('59 (ruling 1): on cattle work, a ten-word sentence typed key by key is all in the What box, and the focus is still there',
          up && SENTENCE.split(' ').length === 10 && value === SENTENCE && focused,
          up ? `What "${value}" · focus ${focused ? 'in the box' : `on ${await page.evaluate(FOCUS)}`}` : 'the cattle work form did not open — nothing typed')
        await page.locator('[data-audit="record-throw-away"]').first().click().catch(() => {})
        await clearDraft()
      }

      // Ruling 2 — a hand fed today; the owner opens Today. A count first, so
      // there is an on-hand number to say; then the hand's feeding, by the hand.
      const HAND_NAME = `${PREFIX} Hand`
      const ranchDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date())
      const { data: stack } = await admin.from('places').select('id, name').eq('ranch_id', ranchId).limit(1).maybeSingle()
      const { data: hand, error: hErr } = await admin.auth.admin.createUser({ email: HAND_EMAIL, email_confirm: true, user_metadata: { smoke: true } })
      const handId = hand?.user?.id ?? null
      const fedId = randomUUID()
      let seedErr = hErr?.message ?? ''
      if (handId && stack) {
        await admin.from('profiles').upsert({ id: handId, email: HAND_EMAIL, display_name: HAND_NAME })
        const steps = [
          await admin.from('ranch_members').insert({ ranch_id: ranchId, user_id: handId, role: 'member' }),
          await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, device_id: null, type: 'hay_inventory', ts: new Date(Date.now() - 60_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, place_id: null, bales: 50, as_of: ranchDay } }),
          await admin.from('events').insert({ id: fedId, user_id: handId, ranch_id: ranchId, device_id: null, type: 'hay_fed', ts: new Date().toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, bales: 3, herd_lot_id: lotId, place_id: stack.id } }),
        ]
        seedErr = steps.map(r => r.error?.message).filter(Boolean).join(' · ')
      }
      // Block 60 (PK): a second bunch fed yesterday and the day before, never today — the row that keeps "Repeat last feeding".
      const oldLot = randomUUID()
      {
        const old = [
          await admin.from('herd_lots').insert({ id: oldLot, ranch_id: ranchId, class: 'cows', name: `${PREFIX} old bunch`, head_count: 12, avg_weight: 1100, weight_unit: 'lb', created_by: userId, updated_by: userId }),
          await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, type: 'head_count_set', ts: new Date(Date.now() - 3 * 86_400_000).toISOString(), schema_version: 1, payload: { lot_id: oldLot, reason: 'created', source: 'manual', head_after: 12, head_before: null, schema_version: 1 } }),
          await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, device_id: null, type: 'hay_fed', ts: new Date(Date.now() - 50 * 3_600_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, bales: 4, herd_lot_id: oldLot, place_id: stack?.id ?? null } }),
          await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, device_id: null, type: 'hay_fed', ts: new Date(Date.now() - 26 * 3_600_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, bales: 4, herd_lot_id: oldLot, place_id: stack?.id ?? null } }),
          // Block 58b: three more days, so the ranch has fed on FIVE days before this morning's count.
          ...await Promise.all([74, 98, 122].map(h => admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, device_id: null, type: 'hay_fed', ts: new Date(Date.now() - h * 3_600_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, bales: 4, herd_lot_id: oldLot, place_id: stack?.id ?? null } }))),
        ]
        const e = old.map(r => r.error?.message).filter(Boolean).join(' · ')
        if (e) seedErr = [seedErr, e].filter(Boolean).join(' · ')
      }
      await page.goto('/today', { waitUntil: 'domcontentloaded' })
      const row = page.locator(`[data-audit="repeat-row"][data-lot="${lotId}"]`)
      const lead = row.locator('[data-audit="fed-today"]')
      const painted = await lead.waitFor({ state: 'visible', timeout: 25_000 }).then(() => true).catch(() => false)
      const txt = async (l: ReturnType<typeof page.locator>) => ((await l.innerText({ timeout: 3_000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
      const who = await txt(row.locator('[data-audit="fed-today-who"]'))
      const leadText = await txt(lead)
      const cardOnHand = (await txt(row.locator('[data-audit="fed-today-on-hand"]'))).replace(/\D/g, '')
      const placeOnHand = ((await txt(page.locator('[data-audit="place-on-hand"]'))).match(/^[\d,]+/)?.[0] ?? '').replace(/\D/g, '')
      const firstRow = (await page.locator('[data-audit="repeat-row"]').first().getAttribute('data-lot').catch(() => null)) === lotId
      const main = await txt(row.locator('[data-audit="repeat-now"]'))
      const whoBox = await row.locator('[data-audit="fed-today-who"]').evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), transform: getComputedStyle(el).textTransform })).catch(() => ({ size: 0, transform: '?' }))
      record('59 (ruling 2): a hand fed today — the owner\'s Today leads with the hand\'s name · the time, then the bales, the bunch, the place and the bales on hand, and the main action is Feed again',
        !seedErr && painted && firstRow && new RegExp(`^${HAND_NAME} · \\d{1,2}:\\d{2} [AP]M$`).test(who) && whoBox.size >= 17 && whoBox.transform === 'none'
          && /\b3 bales\b/.test(leadText) && leadText.includes(`${PREFIX} bunch`) && leadText.includes(stack?.name ?? '\u0000') && cardOnHand !== '' && cardOnHand === placeOnHand && main === 'Feed again',
        seedErr ? `the hand's feeding could not be seeded (${seedErr}) — nothing read` : painted ? `"${leadText}" · who at ${whoBox.size}px · on hand ${cardOnHand || 'missing'} (Your place says ${placeOnHand || 'nothing'}) · first row ${firstRow} · main button "${main}"` : 'no fed-today row painted for the bunch the hand fed')

      // Block 58b: a count today, feeding on five earlier days. The hay card still says how long the hay
      // lasts — worked from the feeding before the count — and its on-hand line is still Block 58's
      // equation: the count, plus what was added, less ONLY what was fed after it. Identity first: the
      // header names this run's own ranch. What the lines must say is read from the ledger's own rows.
      {
        const hp = await page.context().newPage()
        await hp.goto('/ranch/hay', { waitUntil: 'domcontentloaded' }).catch(() => {})
        const header = ((await hp.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => hp.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
        const mine = header.includes(PREFIX)
        const details = hp.locator('[data-audit="hay-details"]').first()
        await details.waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
        if ((await details.getAttribute('data-open').catch(() => null)) !== 'true') await hp.locator('[data-audit="hay-details-summary"]').first().click({ timeout: 8_000 }).catch(() => {})
        await hp.locator('[data-audit="hay-details"][data-open="true"]').first().waitFor({ timeout: 8_000 }).catch(() => {})
        const open = (await details.getAttribute('data-open').catch(() => null)) === 'true'
        const paintedLine = async (sel: string) => ((await hp.locator(sel).first().innerText({ timeout: 5_000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
        const runOut = await paintedLine('[data-audit="hay-run-out"]'), equation = await paintedLine('[data-audit="hay-equation"]')
        await hp.close()
        const { data: hayRows } = await admin.from('events').select('type, ts, payload').eq('ranch_id', ranchId).in('type', ['hay_fed', 'hay_inventory', 'bales_stacked']).is('deleted_at', null).is('superseded_by', null).is('voided_at', null)
        const rowsNow = (hayRows ?? []) as { type: string; ts: string; payload: { bales?: number } }[]
        const counted = rowsNow.filter(r => r.type === 'hay_inventory').sort((a, b) => b.ts.localeCompare(a.ts))[0]
        const dayOf = (ts: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date(ts))
        const feeds = rowsNow.filter(r => r.type === 'hay_fed')
        const before = counted ? feeds.filter(r => Date.parse(r.ts) < Date.parse(counted.ts)) : []
        const earlierDays = new Set(before.map(r => dayOf(r.ts)).filter(d => d < ranchDay)).size
        const fedAfter = counted ? feeds.filter(r => Date.parse(r.ts) > Date.parse(counted.ts)).reduce((n, r) => n + (r.payload.bales ?? 0), 0) : -1
        const fedDays = new Set(feeds.map(r => dayOf(r.ts))).size
        const setUp = mine && open && !!counted && dayOf(counted.ts) === ranchDay && earlierDays === 5 && rowsNow.every(r => r.type !== 'bales_stacked')
        const cantSay = `could not confirm the case (header "${header}", Details open ${open}, count today ${!!counted && dayOf(counted.ts) === ranchDay}, earlier feeding days ${earlierDays}) — nothing judged`
        const m = /^Runs out around .+ at [\d.,]+ bales\/day over the last 14 days \(fed on (\d+) of 14\)\.$/.exec(runOut)
        record('58b: a count today and feeding on five earlier days — the hay card says when the hay runs out, worked from the feeding before the count',
          setUp && !!m && Number(m[1]) === fedDays && fedDays >= 6,
          setUp ? `"${runOut || 'no run-out line painted'}" · the ledger has feeding on ${fedDays} of the last 14 days, ${earlierDays} of them before today's count` : cantSay)
        const want = counted ? `${counted.payload.bales} counted ` : ''
        const tail = `+ 0 added − ${fedAfter} fed = ${(counted?.payload.bales ?? 0) - fedAfter} bales on hand, across the ranch since that count — not any one stack’s balance.`
        record('58b: and its on-hand line is still the count, plus what was added, less only what was fed AFTER the count',
          setUp && equation.startsWith(want) && equation.endsWith(tail) && before.reduce((n, r) => n + (r.payload.bales ?? 0), 0) > 0,
          setUp ? `"${equation || 'no equation painted'}" · fed after the count ${fedAfter} · fed before it ${before.reduce((n, r) => n + (r.payload.bales ?? 0), 0)}, none of it in the line` : cantSay)
      }

      // Block 60 (PK's ruling on 59): the small label is the row's own — "Fed today" over a feeding
      // from today, "Repeat last feeding" over one from an earlier day. Identity: each row by its bunch.
      // PK (Block 60 ruling): the label is styled like the card's other small labels, capitals and all, so it is read without regard to case.
      {
        const eyebrow = async (lot: string) => {
          const r = page.locator(`[data-audit="repeat-row"][data-lot="${lot}"]`)
          const there = await r.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false)
          return { there, label: there ? await txt(r.locator('[data-audit="repeat-eyebrow"]')) : '', button: there ? await txt(r.locator('[data-audit="repeat-now"]')) : '', text: there ? await txt(r) : '' }
        }
        const todayRow = await eyebrow(lotId), oldRow = await eyebrow(oldLot)
        const stale = await page.getByText('Repeat a feeding', { exact: true }).count()
        record('60 (item 3): a feeding row from today reads "Fed today" above it',
          !seedErr && todayRow.there && todayRow.label.toLowerCase() === 'fed today' && todayRow.button === 'Feed again',
          todayRow.there ? `label "${todayRow.label}" · button "${todayRow.button}"` : 'no row for the bunch fed today — nothing read')
        record('60 (item 3): a feeding row from an earlier day keeps "Repeat last feeding" above it',
          !seedErr && oldRow.there && oldRow.label.toLowerCase() === 'repeat last feeding' && oldRow.button === 'Record 4 bales now' && /last logged yesterday/.test(oldRow.text) && stale === 0,
          oldRow.there ? `label "${oldRow.label}" · button "${oldRow.button}" · "${oldRow.text.slice(0, 90)}"` : `no row for the bunch fed yesterday${seedErr ? ` (${seedErr})` : ''} — nothing read`)
      }

      // Ruling 3 — Feed again: one strip, one Undo, and the tap reaches it.
      await row.locator('[data-audit="repeat-now"]').click({ timeout: 8_000 }).catch(() => {})
      await page.waitForTimeout(700)
      const STRIPS = `(function(){
        var shown = function(e){ var b = e.getBoundingClientRect(); var cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' };
        var strips = Array.from(document.querySelectorAll('[data-audit="save-strip"]')).filter(shown);
        var undos = Array.from(document.querySelectorAll('button')).filter(function(b){ return /^Undo/.test((b.innerText || '').trim()) && shown(b) });
        var hit = '';
        if (undos[0]) { var r = undos[0].getBoundingClientRect(); var at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); hit = at && undos[0].contains(at) ? 'the Undo button' : ((at && at.closest('[data-audit]') ? at.closest('[data-audit]').getAttribute('data-audit') : (at ? at.tagName : 'nothing'))) }
        return { strips: strips.length, labels: strips.map(function(s){ return s.getAttribute('data-label') + ' [' + s.getAttribute('data-state') + ']' }), undos: undos.length, hit: hit };
      })()`
      type Strips = { strips: number; labels: string[]; undos: number; hit: string }
      const atSave = await page.evaluate(STRIPS) as Strips
      // And all the way to Sent: never a second strip for the one record.
      let most = atSave.strips, sent = false
      for (let i = 0; i < 80 && !sent; i++) {
        const now = await page.evaluate(STRIPS) as Strips
        most = Math.max(most, now.strips)
        sent = now.labels.some(l => /\[synced\]$/.test(l))
        if (!sent) await page.waitForTimeout(500)
      }
      const { count: rowsMade } = await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', ranchId).eq('type', 'hay_fed').eq('user_id', userId).eq('payload->>bales', '3')
      record('59 (ruling 3): Feed again shows ONE Saved strip with ONE Undo, the tap reaches it, and it stays one strip until Sent — one row in the ledger',
        atSave.strips === 1 && atSave.undos === 1 && atSave.hit === 'the Undo button' && most === 1 && sent && rowsMade === 1,
        `at the save: ${atSave.strips} strip(s) ${JSON.stringify(atSave.labels)} · ${atSave.undos} Undo · the tap would hit ${atSave.hit || 'nothing'} · most strips at once ${most} · Sent ${sent} · rows ${rowsMade}`)

      // Ruling 2, the rest: the owner's own feeding says "You", and the card opens that entry.
      let own = ''
      for (let i = 0; i < 30 && !/^You · /.test(own); i++) { own = await txt(row.locator('[data-audit="fed-today-who"]')); if (!/^You · /.test(own)) { await page.waitForTimeout(1_000); if (i === 12) await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {}) } }
      const entry = (await lead.getAttribute('data-entry').catch(() => null)) ?? ''
      await lead.click({ timeout: 8_000 }).catch(() => {})
      await page.waitForURL(u => u.pathname.startsWith('/ranch/activity/'), { timeout: 15_000 }).catch(() => {})
      const landed = new URL(page.url()).pathname
      record('59 (ruling 2): the owner\'s own feeding reads "You · the time", and tapping the card opens that entry',
        /^You · \d{1,2}:\d{2} [AP]M$/.test(own) && entry !== '' && entry !== fedId && landed === `/ranch/activity/${entry}`,
        `who "${own}" · entry ${entry.slice(0, 8) || 'none'} · landed ${landed}`)

      // The two words.
      await openTile('hay_fed')
      await page.locator('[data-audit="fed-to"]').waitFor({ timeout: 15_000 }).catch(() => {})
      const labels = await page.locator('[data-audit="record-sheet"] form label').evaluateAll(els => els.map(e => (e.textContent ?? '').replace(/\s+/g, ' ').trim()))
      await page.locator('[data-audit="record-cancel"]').click().catch(() => {})
      await clearDraft()
      await page.goto('/account/trash', { waitUntil: 'domcontentloaded' })
      await page.locator('main h1').waitFor({ timeout: 15_000 }).catch(() => {})
      const trash = await txt(page.locator('main'))
      const SAYS = 'Putting a working back does not change the head count. Check the bunch.'
      record('59: the feeding form\'s place field is "Fed at", and the trash says what putting a working back does — never that a part is not built',
        labels.includes('Fed at') && !labels.includes('Where') && (await txt(page.locator('main h1'))) === 'Trash' && trash.includes(SAYS) && !/built/i.test(trash),
        `feed labels [${labels.join(' | ')}] · trash ${trash.includes(SAYS) ? 'says it' : `"${trash.slice(-140)}"`}${/built/i.test(trash) ? ' · still says "built"' : ''}`)
    }

    // 5 — the hold menu offers nothing dead
    await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
    await page.locator('[data-audit="lot-row"]').first().waitFor({ timeout: 15_000 }).catch(() => {})
    const held = await hold(page, `[data-audit="lot-row"]#lot-${lotId}`)
    const opens = await page.locator('[data-audit="row-action-open"]').count()
    const fixes = await page.locator('[data-audit="row-action-fix"]').count()
    const extras = await page.locator('[data-audit="row-action-extra"]').count()
    record('the hold menu offers nothing that does nothing', held && opens === 0 && fixes === 1 && extras >= 1,
      `held ${held} · Open ${opens} · Fix ${fixes} · other actions ${extras}`)

    // 6 — an Undo is reachable: nothing is drawn over it
    await page.locator('[data-audit="row-action-delete"]').click().catch(() => {})
    await page.locator('[data-audit="undo-button"]').waitFor({ timeout: 12_000 }).catch(() => {})
    const reach = await page.evaluate(() => {
      const btn = document.querySelector('[data-audit="undo-button"]')
      if (!btn) return { found: false, hits: 'no undo at all', pills: 0 }
      const r = btn.getBoundingClientRect()
      const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { found: true, hits: at && btn.contains(at) ? '' : (at?.closest('[data-audit]')?.getAttribute('data-audit') ?? at?.tagName ?? 'something'), pills: document.querySelectorAll('[data-audit="record-fab"]').length }
    })
    record('an Undo is reachable — nothing is drawn over it', reach.found && reach.hits === '' && reach.pills === 0,
      `undo present ${reach.found} · the tap would hit ${reach.hits || 'the Undo button'} · pills ${reach.pills}`)
    await page.locator('[data-audit="undo-button"]').click().catch(() => {})
    await page.waitForTimeout(1_200)

    // 6b — ANY Undo owns the bottom of the screen, a receipt's too. A record that
    // could not be sent (then one that is only waiting) is put on the phone, a
    // bunch is split, and for ten seconds the receipt's Undo is read off the
    // painted page: whole, inside the screen, every point of it its own, and no
    // fixed element touching it edge to edge. Then it is tapped where a thumb
    // would, the split is read back off the ranch, and the line that stood down
    // is read again once no Undo is left. Identity first: the line must have
    // said the stuck record BEFORE the split, or the case proves nothing.
    {
      const lot6 = randomUUID(), LOT6 = `${PREFIX} undo bunch`
      await admin.from('herd_lots').insert({ id: lot6, ranch_id: ranchId, class: 'cows', name: LOT6, head_count: 220, avg_weight: 1100, weight_unit: 'lb', created_by: userId, updated_by: userId })
      await admin.from('events').insert({ id: randomUUID(), user_id: userId, ranch_id: ranchId, type: 'head_count_set', ts: new Date().toISOString(), schema_version: 1, payload: { lot_id: lot6, reason: 'created', source: 'manual', head_after: 220, head_before: null, schema_version: 1 } })
      const UNDO6 = `(function(){
        var undo = document.querySelector('[data-audit="take-back"]');
        var line = document.querySelector('[data-audit="waiting-line"]');
        var unsent = 0; try { unsent = JSON.parse(localStorage.getItem('dryline_outbox_v1') || '[]').filter(function(i){ return i.state !== 'synced' }).length } catch (e) {}
        var out = { undo: !!undo, text: undo ? (undo.innerText || '').trim() : '', w: 0, h: 0, x: 0, y: 0, inView: false, missed: -1, over: [], touching: [], line: line ? (line.innerText || '').split('\\n')[0].trim() : '', unsent: unsent };
        if (!undo) return out;
        var u = undo.getBoundingClientRect();
        out.w = Math.round(u.width); out.h = Math.round(u.height); out.x = u.left + u.width / 2; out.y = u.top + u.height / 2;
        out.inView = u.top >= 0 && u.left >= 0 && u.bottom <= window.innerHeight && u.right <= window.innerWidth && u.width > 0;
        out.missed = 0;
        for (var i = 1; i < 8; i++) for (var j = 1; j < 4; j++) {
          var at = document.elementFromPoint(u.left + u.width * i / 8, u.top + u.height * j / 4);
          if (!at || !undo.contains(at)) { out.missed++; var named = at ? at.closest('[data-audit]') : null; var who = named ? named.getAttribute('data-audit') : (at ? at.tagName.toLowerCase() : 'nothing'); if (out.over.indexOf(who) < 0) out.over.push(who) }
        }
        Array.from(document.querySelectorAll('body *')).forEach(function(e){
          if (e.contains(undo) || undo.contains(e)) return;
          var cs = getComputedStyle(e); if (cs.position !== 'fixed' || cs.visibility === 'hidden' || cs.display === 'none' || cs.pointerEvents === 'none') return;
          var b = e.getBoundingClientRect(); if (b.width === 0 || b.height === 0) return;
          if (b.left < u.right && b.right > u.left && b.top < u.bottom && b.bottom > u.top) out.touching.push(e.getAttribute('data-audit') || e.tagName.toLowerCase());
        });
        return out;
      })()`
      type Undo6 = { undo: boolean; text: string; w: number; h: number; x: number; y: number; inView: boolean; missed: number; over: string[]; touching: string[]; line: string; unsent: number }
      const lineSays = async () => ((await page.locator('[data-audit="waiting-line"]').innerText().catch(() => '')) || '').split('\n')[0].trim()
      for (const kind of ['refused', 'waiting'] as const) {
        const WANT = kind === 'refused' ? "1 couldn't send" : '1 waiting for signal'
        const seen: string[] = []
        let ok = true
        for (const width of [390, 320]) {
          await page.setViewportSize({ width, height: 844 })
          await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
          // The stuck record: a sighting with no bunch, which the ranch refuses every time it is offered
          // and writes nothing for; or the same record held back from sending, which is only waiting.
          const stuckId = randomUUID()
          const stuck = { id: stuckId, body: { id: stuckId, type: 'bunch_seen' }, label: `${PREFIX} stuck record`, createdAt: Date.now() - 60_000, attempts: 1,
            ...(kind === 'refused' ? { state: 'failed', lastError: 'Pick the bunch you saw.' } : { state: 'queued', holdUntil: Date.now() + 3_600_000 }) }
          await page.evaluate(`localStorage.setItem('dryline_outbox_v1', ${JSON.stringify(JSON.stringify([stuck]))})`)
          await page.reload({ waitUntil: 'domcontentloaded' })
          let before = ''
          for (let i = 0; i < 40 && before !== WANT; i++) { before = await lineSays(); if (before !== WANT) await page.waitForTimeout(500) }
          const row6 = `[data-audit="lot-row"]#lot-${lot6}`
          await page.locator(row6).waitFor({ timeout: 20_000 }).catch(() => {})
          // Each step says whether it happened, so a split that was never made names the step it stopped at —
          // a check that could not get to its subject says so, and what was on the screen.
          const steps: string[] = []
          let heldOpen = false
          for (let i = 0; i < 3 && !heldOpen; i++) {
            await page.locator(row6).first().evaluate(e => e.scrollIntoView({ block: 'center' })).catch(() => {})
            await page.waitForTimeout(400)
            heldOpen = await hold(page, row6)
            if (!heldOpen) await page.waitForTimeout(1_500)
          }
          steps.push(`hold menu ${heldOpen}`)
          const OFF = `${PREFIX} undo off ${kind} ${width}`
          const step = async (name: string, run: () => Promise<unknown>) => { const did = await run().then(() => true).catch(() => false); steps.push(`${name} ${did}`); return did }
          await step('Split tapped', () => page.locator('[data-audit="row-action-extra"]', { hasText: 'Split' }).first().click({ timeout: 8_000 }))
          await step('split form', () => page.locator('[data-audit="split-lot-choice"]').first().waitFor({ timeout: 20_000 }))
          await step('22 typed', () => page.getByLabel('How many leave').fill('22', { timeout: 8_000 }))
          await step('named', () => page.locator('[data-audit="split-name"]').fill(OFF, { timeout: 8_000 }))
          await step('Record the split tapped', () => page.getByRole('button', { name: 'Record the split', exact: true }).click({ timeout: 8_000 }))
          const undoCame = await step('receipt Undo painted', () => page.locator('[data-audit="take-back"]').waitFor({ timeout: 45_000 }))
          if (!undoCame) steps.push(`on screen: ${await page.evaluate(`(function(){ var named = Array.from(document.querySelectorAll('[data-audit$="sheet"], [role="dialog"], [data-audit="save-strip"], [data-audit="undo-strip"], [role="alert"]')).map(function(e){ return (e.getAttribute('data-audit') || e.getAttribute('role')) + ' "' + (e.innerText || '').split(/[\\n\\r\\t ]+/).join(' ').trim().slice(0, 140) + '"' }); return location.pathname + ' · ' + (named.join(' · ') || 'no sheet, strip or alert') })()`).catch(() => 'unreadable')}`)
          // Its ten seconds, read five times: the worst reading is the one that counts.
          let worst: Undo6 | null = null, reads = 0, clean = 0
          const t0 = Date.now()
          while (Date.now() - t0 < 10_000) {
            const m = await page.evaluate(UNDO6) as Undo6
            reads++
            const good = m.undo && m.inView && m.missed === 0 && m.touching.length === 0 && m.line === '' && m.unsent >= 1 && m.h >= 48
            if (good) clean++; else if (!worst) worst = m
            await page.waitForTimeout(2_300)
          }
          const last = await page.evaluate(UNDO6) as Undo6
          const { data: made } = await admin.from('herd_lots').select('id').eq('ranch_id', ranchId).eq('name', OFF).is('deleted_at', null)
          // The tap, where a thumb would land. It must take the split back: the heads return and the new bunch is gone.
          if (last.undo) await page.mouse.click(last.x, last.y)
          const putBack = await page.locator('[data-audit="undo-button"]').waitFor({ timeout: 10_000 }).then(() => true).catch(() => false)
          let head = 0, left = -1
          for (let i = 0; i < 20; i++) {
            const { data: src } = await admin.from('herd_lots').select('head_count').eq('id', lot6).single()
            const { data: still } = await admin.from('herd_lots').select('id').eq('ranch_id', ranchId).eq('name', OFF).is('deleted_at', null)
            head = (src as { head_count: number } | null)?.head_count ?? 0; left = still?.length ?? -1
            if (head === 220 && left === 0) break
            await page.waitForTimeout(500)
          }
          // And once no Undo is left on the screen, the line is back, in the same words.
          let after = '', undosLeft = 1
          for (let i = 0; i < 40; i++) {
            undosLeft = await page.locator('[data-audit="undo-button"], [data-audit="take-back"]').count()
            after = await lineSays()
            if (undosLeft === 0 && after === WANT) break
            await page.waitForTimeout(500)
          }
          const good = before === WANT && reads >= 4 && clean === reads && (made?.length ?? 0) === 1 && putBack && head === 220 && left === 0 && undosLeft === 0 && after === WANT
          if (!good) ok = false
          const bad = worst ?? last
          seen.push(`${width}: ${undoCame ? 'split made by hand' : `THE SPLIT WAS NOT MADE — ${steps.join(', ')}`} · line before "${before}" · Undo "${last.text}" ${last.w}×${last.h} clear in ${clean} of ${reads} reads over ten seconds${clean === reads ? '' : ` (worst: present ${bad.undo}, in view ${bad.inView}, ${bad.missed} of 21 points taken by ${bad.over.join(', ') || 'nothing'}, touching ${bad.touching.join(', ') || 'nothing'}, line drawn "${bad.line}", unsent on the phone ${bad.unsent})`} · split made ${made?.length ?? 0} bunch · the tap: put-back strip ${putBack}, bunch back to ${head} head, new bunch left ${left} · line after "${after}" with ${undosLeft} Undo left`)
          await page.evaluate(`localStorage.removeItem('dryline_outbox_v1')`).catch(() => {})
          await admin.from('herd_lots').delete().eq('ranch_id', ranchId).like('name', `${PREFIX} undo off%`)
          await admin.from('herd_lots').update({ head_count: 220 }).eq('id', lot6)
        }
        record(kind === 'refused'
          ? 'an Undo is never covered: with one record that couldn\'t send on the phone, a split\'s Undo is whole and its own for ten seconds at 390 and 320, the tap takes the split back, and "1 couldn\'t send" shows again after'
          : 'an Undo is never covered: with one record waiting for signal on the phone, a split\'s Undo is whole and its own for ten seconds at 390 and 320, the tap takes the split back, and "1 waiting for signal" shows again after',
          ok, seen.join(' | '))
      }
      await page.setViewportSize({ width: 390, height: 844 })
      await page.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
      await admin.from('events').delete().eq('ranch_id', ranchId).eq('type', 'group_action')
      await admin.from('events').delete().eq('ranch_id', ranchId).eq('payload->>lot_id', lot6)
      await admin.from('herd_lots').delete().eq('id', lot6)
    }

    // ── Block 64 — "This week on my ground" says only what matters this time of year ──
    // Read as painted. Identity first: the section says which day it judged the season on (data-day)
    // and which fixed week it was handed (data-week), and a check reads those before any line.
    // A preview takes the day and the week a check pushes (x-ranch-day, x-wx-week); production
    // ignores both, so there the winter check reads the real day when it is winter, and the
    // checks that need another day or a fixed week are named gaps.
    {
      const WX = '/weather?fips=30069'
      const open64 = async (extra: Record<string, string>, path = WX) => {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: { ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}), ...extra } })
        const pg = await c.newPage()
        await pg.goto(path, { waitUntil: 'domcontentloaded' })
        return { c, pg }
      }
      const READS = `(function(){
        var s = document.querySelector('[data-audit="weather-reads"]');
        var lines = Array.from(document.querySelectorAll('[data-audit^="read-"][data-audit$="-line"]')).map(function(e){ return { key: e.getAttribute('data-audit').replace(/^read-|-line$/g, ''), text: (e.innerText || '').replace(/\\s+/g, ' ').trim() } });
        return { there: !!s, day: s ? s.getAttribute('data-day') || '' : '', week: s ? s.getAttribute('data-week') || '' : '', lines: lines, title: (document.querySelector('[data-audit="weather-title"]') || {}).innerText || '', forecast: !!document.querySelector('[data-audit="forecast-strip"]'), page: (document.body.innerText || '').replace(/\\s+/g, ' ') };
      })()`
      type Reads = { there: boolean; day: string; week: string; lines: { key: string; text: string }[]; title: string; forecast: boolean; page: string }
      // The forecast is what the section is made from: wait for it, then give the section its moment to stream in behind it.
      const reads = async (pg: Page): Promise<Reads> => {
        await pg.locator('[data-audit="forecast-strip"]').waitFor({ timeout: 30_000 }).catch(() => {})
        await pg.locator('[data-audit="weather-reads"]').waitFor({ timeout: 12_000 }).catch(() => {})
        return await pg.evaluate(READS) as Reads
      }
      const line = (r: Reads, key: string) => r.lines.find(l => l.key === key)?.text ?? ''
      const HAY_SPRAY = /\b(haying|spraying|spray)\b/i
      const winterDay = (d: string) => { const md = d.slice(5); return md >= '11-01' || md <= '03-31' }

      // 1 — winter: no haying, no spraying anywhere; Ice, Cold and Snow, in that order.
      {
        const push: Record<string, string> = ON_PRODUCTION ? {} : { 'x-ranch-day': '2026-12-16' }
        const { c, pg } = await open64(push)
        const w = await reads(pg)
        const sure = /Petroleum/.test(w.title) && w.forecast && w.there && (ON_PRODUCTION ? /^\d{4}-\d{2}-\d{2}$/.test(w.day) : w.day === '2026-12-16')
        const name = '64 (rulings 1, 2): on Dec 16 nothing for haying or spraying is on Weather, Today or the morning page; Ice, Cold and Snow are there in that order, each a day, a number or its honest line'
        if (sure && ON_PRODUCTION && !winterDay(w.day)) gap(name, `${BASE} is production and it is ${w.day} there, not winter — the day cannot be pushed; a real check on a preview`)
        else {
          const wrong: string[] = []
          const keys = w.lines.map(l => l.key).join(',')
          if (sure) {
            if (keys !== 'ice,cold,snow') wrong.push(`lines are [${keys}]`)
            if ((await pg.locator('[data-audit="read-haying"], [data-audit="read-spray"], [data-audit="read-frost"], [data-audit="read-rain"]').count()) > 0) wrong.push('an out-of-season line is on the page')
            if (HAY_SPRAY.test(w.page)) wrong.push(`Weather says "${(HAY_SPRAY.exec(w.page) ?? [''])[0]}"`)
            if (!/^(Chop ice .+|No ice-making nights this week)$/.test(line(w, 'ice'))) wrong.push(`Ice: "${line(w, 'ice')}"`)
            if (/inch|\d\s?in\b|"|″/i.test(line(w, 'ice'))) wrong.push('the ice line gives inches')
            if (!/(Coldest .+ · −?\d+°|[Ww]indiest .+ · \d+ mph)/.test(line(w, 'cold'))) wrong.push(`Cold: "${line(w, 'cold')}"`)
            if (!/^(Snow .+|No snow this week)$/.test(line(w, 'snow'))) wrong.push(`Snow: "${line(w, 'snow')}"`)
            // Each line keeps its How, one tap away.
            for (const k of ['ice', 'cold', 'snow']) {
              await pg.locator(`[data-audit="read-${k}-why-summary"]`).click().catch(() => {})
              const how = ((await pg.locator(`[data-audit="read-${k}-why"] li`).first().innerText({ timeout: 4_000 }).catch(() => '')) ?? '').trim()
              if (!how) wrong.push(`${k}: no How behind the tap`)
            }
            // Today (signed in) and the morning page: the words are nowhere.
            await page.goto('/today', { waitUntil: 'domcontentloaded' })
            const todayThere = await page.locator('main [data-audit="morning-top"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
            await page.locator('[data-audit="morning-weather"]').first().waitFor({ timeout: 20_000 }).catch(() => {})
            const todayText = ((await page.locator('main').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
            if (!todayThere) wrong.push('could not confirm Today')
            else if (HAY_SPRAY.test(todayText)) wrong.push(`Today says "${(HAY_SPRAY.exec(todayText) ?? [''])[0]}"`)
            await pg.goto('/?fips=30069', { waitUntil: 'domcontentloaded' })
            const mornThere = await pg.locator('[data-audit="morning-weather"]').waitFor({ state: 'visible', timeout: 25_000 }).then(() => true).catch(() => false)
            const mornText = ((await pg.locator('main').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
            if (!mornThere) wrong.push('could not confirm the morning page')
            else if (HAY_SPRAY.test(mornText) || (await pg.locator('[data-audit="read-haying"], [data-audit="read-spray"]').count()) > 0) wrong.push('the morning page names haying or spraying')
          }
          record(name, sure && wrong.length === 0,
            !sure ? `could not confirm Petroleum County's Weather with its forecast and the section (title "${w.title.replace(/\s+/g, ' ').slice(0, 40)}", forecast ${w.forecast}, section ${w.there}, day "${w.day}") — nothing judged`
              : wrong.length ? wrong.join(' · ') : `day ${w.day}${ON_PRODUCTION ? ' (the real day)' : ' (pushed)'} · Ice: "${line(w, 'ice')}" · Cold: "${line(w, 'cold')}" · Snow: "${line(w, 'snow')}" · Today and the morning page say nothing of haying or spraying`)
        }
        await c.close()
      }

      // 2 — ice, against fixed weeks. Dec 16 2026 is a Wednesday: the 18, 5 and −3 nights end Friday,
      //     Saturday and Sunday morning; Thursday, Friday and Saturday never get above 32.
      {
        const name = '64 (ruling 2): lows 25/18/5/−3/22 under highs 40/30/20/28/41 name the three ice mornings and one no-thaw stretch, with no inches; a week with no night at 20 or under says so'
        if (ON_PRODUCTION) gap(name, `a fixed week of highs and lows: ${PUSHED}`)
        else {
          const WEEK = '40/25,30/18,20/5,28/-3,41/22', MILD = '40/25,38/22,45/30'
          const a = await open64({ 'x-ranch-day': '2026-12-16', 'x-wx-week': WEEK })
          const ra = await reads(a.pg)
          await a.pg.locator('[data-audit="read-ice-why-summary"]').click().catch(() => {})
          const how = ((await a.pg.locator('[data-audit="read-ice-why"]').innerText({ timeout: 5_000 }).catch(() => '')) ?? '').replace(/\s+/g, ' ')
          await a.c.close()
          const b = await open64({ 'x-ranch-day': '2026-12-16', 'x-wx-week': MILD })
          const rb = await reads(b.pg)
          await b.c.close()
          const sure = ra.there && rb.there && ra.day === '2026-12-16' && ra.week === WEEK && rb.week === MILD
          const ice = line(ra, 'ice'), mild = line(rb, 'ice')
          const mornings = /low 18° — ice Friday morning/.test(how) && /low 5° — ice Saturday morning/.test(how) && /low −3° — ice Sunday morning/.test(how) && !/low 25° —/.test(how) && !/low 22° —/.test(how)
          record(name,
            sure && ice === 'Chop ice Friday through Sunday · no thaw Thursday through Saturday' && mornings && !/inch|\d\s?in\b|"|″/i.test(`${ice} ${how}`) && mild === 'No ice-making nights this week',
            sure ? `"${ice}" · How names the 18, 5 and −3 mornings: ${mornings} · mild week: "${mild}"` : `the section did not take the week it was handed (day "${ra.day}", week "${ra.week}" / "${rb.week}") — nothing judged`)
        }
      }

      // 3 — Jul 1: Haying and Spraying, and no winter line.
      {
        const name = '64 (ruling 1): on Jul 1 Haying and Spraying are on Weather, and Ice, Cold and Snow are not'
        if (ON_PRODUCTION) gap(name, `the ranch's day set to Jul 1: ${PUSHED}`)
        else {
          const { c, pg } = await open64({ 'x-ranch-day': '2026-07-01' })
          const j = await reads(pg)
          const winter = await pg.locator('[data-audit="read-ice"], [data-audit="read-cold"], [data-audit="read-snow"]').count()
          await c.close()
          const sure = /Petroleum/.test(j.title) && j.forecast && j.there && j.day === '2026-07-01'
          record(name, sure && line(j, 'haying').length > 0 && line(j, 'spray').length > 0 && winter === 0 && j.lines.length <= 3,
            sure ? `Haying: "${line(j, 'haying')}" · Spraying: "${line(j, 'spray')}" · winter lines ${winter} · ${j.lines.length} lines [${j.lines.map(l => l.key).join(',')}]` : `could not confirm Petroleum County's Weather on Jul 1 (section ${j.there}, day "${j.day}") — nothing judged`)
        }
      }

      // 4 — a ranch with no rain reading this season: no rain line, and nothing about recording rain.
      //     The fast tier's own ranch has a stack and a bunch and has never logged rain.
      {
        const { count: rainRows } = await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', ranchId).eq('type', 'rain')
        await page.goto(WX, { waitUntil: 'domcontentloaded' })
        const acct = await page.locator('header [data-audit="account-button"]').waitFor({ timeout: 20_000 }).then(() => true).catch(() => false)
        const r = await reads(page)
        const sectionText = ((await page.locator('[data-audit="weather-reads"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ')
        const sure = acct && /Petroleum/.test(r.title) && r.forecast && (rainRows ?? 1) === 0
        record('64 (ruling 3): a ranch with no rain reading this season gets no rain line and no words about recording rain — at most three lines',
          sure && !r.lines.some(l => l.key === 'rain') && !/no rain|recorded/i.test(sectionText) && r.lines.length <= 3,
          sure ? `${r.there ? `${r.lines.length} lines [${r.lines.map(l => l.key).join(',')}]` : 'no section on the page'} · rain line ${r.lines.some(l => l.key === 'rain')} · the ranch has ${rainRows} rain readings` : `could not confirm the signed-in ranch's Weather with no rain readings (signed in ${acct}, title "${r.title.replace(/\s+/g, ' ').slice(0, 40)}", forecast ${r.forecast}, rain readings ${rainRows}) — nothing judged`)
      }

      // 5 — carried from Block 60 (54b): an old forecast says its age on Weather too.
      {
        const name = '64 (step 0): on Weather a forecast copy five hours old says "This forecast is 5 hr old." above its days; a fresh one says nothing'
        if (ON_PRODUCTION) gap(name, `the clock five hours on: ${PUSHED}`)
        else {
          const f = await open64({})
          await f.pg.locator('[data-audit="forecast-strip"]').waitFor({ timeout: 30_000 }).catch(() => {})
          const fresh = await f.pg.locator('[data-audit="forecast-old"]').count()
          await f.c.close()
          const o = await open64({ 'x-held-age-h': '5' })
          const strip = await o.pg.locator('[data-audit="forecast-strip"]').waitFor({ timeout: 30_000 }).then(() => true).catch(() => false)
          const oldLine = ((await o.pg.locator('[data-audit="forecast-old"]').innerText({ timeout: 5_000 }).catch(() => '')) ?? '').trim()
          const below = await o.pg.evaluate(`(function(){ var a = document.querySelector('[data-audit="forecast-old"]'), b = document.querySelector('[data-audit="forecast-strip"]'); return a && b ? a.getBoundingClientRect().bottom <= b.getBoundingClientRect().top + 1 : false })()`) as boolean
          await o.c.close()
          record(name, strip && fresh === 0 && /^This forecast is 5 hr old\.$/.test(oldLine) && below,
            strip ? `fresh: ${fresh} age lines · five hours on: "${oldLine}"${below ? ', above the days' : ' — NOT above the days'}` : 'could not confirm the forecast on Weather — nothing judged')
        }
      }
    }

    // ── Block 65 — Markets: what mine are worth, and where to sell them ───────
    // Read as the Test Ranch's OWNER; nothing is written. Identity first on every
    // page: the header names the Test Ranch, the page is Markets (or the bunch it
    // was asked for), and the barn list says whether it holds the fixture barns.
    {
      const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
      const ol = await admin.auth.admin.generateLink({ type: 'magiclink', email: 'kiehl.preston+testranch@gmail.com' })
      const first = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: HDR })
      const p0 = await first.newPage()
      await p0.goto(`/auth/callback?token_hash=${ol.data?.properties?.hashed_token}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await p0.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      const cookies = await first.cookies()
      const as = async (width: number, height: number, extra: Record<string, string> = {}) => {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, extraHTTPHeaders: { ...HDR, ...extra } })
        await c.addCookies(cookies)
        return { c, pg: await c.newPage() }
      }
      const MARKETS = `(function(){
        var q = function(s, r){ return Array.from((r || document).querySelectorAll(s)) };
        var t = function(e){ return e ? (e.innerText || '').replace(/\\s+/g, ' ').trim() : '' };
        var box = function(e){ if (!e) return null; var b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) } };
        var tab = q('nav').filter(function(n){ return getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0 })[0];
        var roots = q('[data-audit="markets-board"],[data-audit="bunch-view"],[data-audit="markets-more"]');
        var view = document.querySelector('[data-audit="bunch-view"]');
        var cmp = document.querySelector('[data-audit="barn-compare"]');
        return {
          ranch: t(document.querySelector('[data-audit="header-ranch"]')), title: t(document.querySelector('[data-audit="markets-title"]')),
          bunch: view ? view.getAttribute('data-id') : null, fixture: cmp ? cmp.getAttribute('data-fixture') : null,
          total: (function(){ var e = document.querySelector('[data-audit="markets-total"]'); return e ? { text: t(e), box: box(e) } : null })(),
          totalMove: (function(){ var e = document.querySelector('[data-audit="markets-total-move"]'); return e ? { text: t(e), box: box(e) } : null })(),
          rows: q('[data-audit="bunch-rows"] [data-audit="bunch-row"]').map(function(r){ return { name: t(r.querySelector('[data-audit="bunch-name"]')), worth: t(r.querySelector('[data-audit="bunch-worth"]')), move: t(r.querySelector('[data-audit="bunch-move"]')), box: box(r) } }),
          barnLine: (function(){ var e = document.querySelector('[data-audit="barn-line"]'); return e ? { text: t(e.querySelector('[data-audit="barn-line-text"]')), box: box(e) } : null })(),
          barns: q('[data-audit="barn-row"]').map(function(r){ var p = r.querySelector('[data-audit="barn-price"]'); return { slug: r.getAttribute('data-slug'), name: t(r.querySelector('[data-audit="barn-name"]')), price: p ? t(p) : null, noSale: t(r.querySelector('[data-audit="barn-no-sale"]')), miles: t(r.querySelector('[data-audit="barn-miles"]')), date: t(r.querySelector('[data-audit="barn-date"]')), head: t(r.querySelector('[data-audit="barn-head"]')), thin: !!r.querySelector('[data-audit="barn-thin"]'), perHead: t(r.querySelector('[data-audit="barn-per-head"]')), text: t(r) } }),
          dotSvgs: q('[data-audit="sale-dots"],[data-audit="bunch-sale-dots"]').length,
          dots: q('[data-audit="sale-dots"] circle,[data-audit="bunch-sale-dots"] circle').length,
          joins: q('svg[data-dots]').reduce(function(n, s){ return n + s.querySelectorAll('path,line,polyline,polygon').length }, 0) + q('svg.recharts-surface').length,
          words: roots.map(function(r){ return (r.innerText || r.textContent || '').replace(/\\s+/g, ' ') }).join(' '),
          small: roots.reduce(function(a, r){ return a.concat(q('a[href], button, summary, select', r).map(function(e){ return { t: t(e).slice(0, 24), h: Math.round(e.getBoundingClientRect().height) } }).filter(function(x){ return x.h > 0 && x.h < 48 })) }, []),
          overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          edge: tab ? Math.round(tab.getBoundingClientRect().top) : window.innerHeight, viewport: window.innerHeight, scrollY: Math.round(window.scrollY),
        };
      })()`
      type Bx = { top: number; bottom: number } | null
      type M65 = { ranch: string; title: string; bunch: string | null; fixture: string | null; total: { text: string; box: Bx } | null; totalMove: { text: string; box: Bx } | null
        rows: { name: string; worth: string; move: string; box: Bx }[]; barnLine: { text: string; box: Bx } | null
        barns: { slug: string; name: string; price: string | null; noSale: string; miles: string; date: string; head: string; thin: boolean; perHead: string; text: string }[]
        dotSvgs: number; dots: number; joins: number; words: string; small: { t: string; h: number }[]; overflowX: number; edge: number; viewport: number; scrollY: number }
      const read65 = async (pg: Page, path: string, wait: string): Promise<M65> => {
        await pg.goto(path, { waitUntil: 'domcontentloaded' })
        await pg.locator(wait).first().waitFor({ timeout: 60_000 }).catch(() => {})
        await pg.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
        return await pg.evaluate(MARKETS) as M65
      }
      const isTest = (m: M65) => /Test Ranch/i.test(m.ranch)
      const cant65 = (m: M65) => `could not confirm the Test Ranch's owner on Markets (header "${m.ranch}", title "${m.title}", bunch ${m.bunch ?? 'none'}) — nothing read`
      const TELLS = /\b(best (barn|price|place|bet)|recommend|we suggest|you should|should (sell|send|haul)|send (them|your)|sell (them )?(at|to) |haul (them )?to|top pick|go with)\b/i
      const MOVE = /^(▲ \+\$[\d,]+|▼ −\$[\d,]+|\$0)$/
      // What the Test Ranch follows, from the database: the rows the page owes.
      const ownerId = ol.data?.user?.id ?? ''
      const { data: prof } = await admin.from('operation_profiles').select('herd, ranch_id').eq('user_id', ownerId).maybeSingle()
      const followedIds = (((prof as { herd?: { followed?: string[] } } | null)?.herd?.followed) ?? []) as string[]
      const { data: liveLots } = followedIds.length ? await admin.from('herd_lots').select('id').in('id', followedIds) : { data: [] }
      const owed = Math.min(4, (liveLots ?? []).length)
      const lotFor = ((liveLots ?? [])[0] as { id?: string } | undefined)?.id ?? ''

      // 1 — 390 × 700: the total, every followed bunch's worth and move, and the barn line are inside the first screen.
      const a = await as(390, 700)
      const m = await read65(a.pg, '/markets', '[data-audit="markets-board"]')
      {
        const name = '65 (ruling 1): at 390 × 700 the total, every followed bunch\'s worth and move, and the barn line are inside the first screen, above the tab bar, before any scroll'
        const inside = (b: Bx) => !!b && b.top >= 0 && b.bottom <= m.edge
        const sure = isTest(m) && m.title === 'Markets' && owed > 0
        record(name, sure && m.scrollY === 0 && !!m.total && /^(about )?\$[\d,]+$/.test(m.total.text) && inside(m.total.box) && (!m.totalMove || inside(m.totalMove.box)) && m.rows.length === owed
          && m.rows.every(r => inside(r.box) && /^(\$[\d,]+|about \$[\d,]+k?|No price)$/.test(r.worth) && (r.move === '' || MOVE.test(r.move))) && !!m.barnLine && inside(m.barnLine.box)
          && /^.+ · [A-Z][a-z]{2} \d{1,2} · (today|yesterday|\d+ days ago)( · an old report)?$/.test(m.barnLine.text),
          sure ? `screen ends at ${m.edge}px of ${m.viewport} · total "${m.total?.text}" ${m.total?.box?.top}–${m.total?.box?.bottom} "${m.totalMove?.text ?? 'no move'}" · ${m.rows.length} of ${owed} rows ${m.rows.map(r => `${r.name} ${r.worth} ${r.move || 'no move'} ${r.box?.top}–${r.box?.bottom}`).join(' | ')} · barn line "${m.barnLine?.text}" ${m.barnLine?.box?.top}–${m.barnLine?.box?.bottom}`
            : owed === 0 && isTest(m) ? 'the Test Ranch follows no live bunch — nothing to read' : cant65(m))
      }
      // 2 — the bunch: every barn row carries a date and miles.
      const b = lotFor ? await read65(a.pg, `/markets?lot=${lotFor}`, '[data-audit="bunch-view"]') : null
      {
        const sure = !!b && isTest(b) && b.bunch === lotFor && b.fixture === 'false'
        record('65 (ruling 2): tap a bunch — every barn row carries a date and miles, five rows at most, and a row with no recent sale has no price',
          sure && b!.barns.length >= 1 && b!.barns.length <= 5 && b!.barns.every(r => /^~[\d,]+ mi$/.test(r.miles) && /^(last sale )?[A-Z][a-z]{2} \d{1,2}$/.test(r.date) && (r.price === null) === (r.noSale === 'No recent sale')),
          sure ? b!.barns.map(r => `${r.name}: ${r.price ?? r.noSale} · ${r.miles} · ${r.date}`).join(' | ') : b ? cant65(b) : 'the Test Ranch follows no live bunch — nothing to open')
        // 3 — dots, never a line; and no sentence says which barn to use — on Markets and in the bunch.
        const both = sure && isTest(m)
        record('65: no path or line joins the sale dots anywhere on Markets — the dots are circles and there is no chart surface, on the first screen and in the bunch',
          both && m.joins === 0 && b!.joins === 0 && m.dotSvgs + b!.dotSvgs >= 1 && m.dots + b!.dots >= 1, both ? `Markets: ${m.dotSvgs} strips, ${m.dots} dots, ${m.joins} joins · bunch: ${b!.dotSvgs} strips, ${b!.dots} dots, ${b!.joins} joins` : 'could not confirm both pages — nothing read')
        record('65: no sentence anywhere on Markets tells the person which barn to use', both && !TELLS.test(m.words) && !TELLS.test(b!.words), both ? ((m.words + ' ' + b!.words).match(TELLS) ?? ['none found'])[0] : 'could not confirm both pages — nothing read')
      }
      await a.c.close()

      // 4 — the fixture barns (a preview takes x-barn-fixture; production ignores it).
      {
        const nOld = '65 (ruling 2): a fixture barn with a 30-day-old sale renders "No recent sale" and no price'
        const nThin = '65 (ruling 2): a fixture barn that sold 12 head renders "thin" and no per-head dollars'
        if (ON_PRODUCTION) { gap(nOld, `the two fixture barns: ${PUSHED}`); gap(nThin, `the two fixture barns: ${PUSHED}`) }
        else if (!lotFor) { record(nOld, false, 'the Test Ranch follows no live bunch — nothing to open'); record(nThin, false, 'the Test Ranch follows no live bunch — nothing to open') }
        else {
          const f = await as(390, 844, { 'x-barn-fixture': '1' })
          const fb = await read65(f.pg, `/markets?lot=${lotFor}`, '[data-audit="bunch-view"]')
          await f.c.close()
          const sure = isTest(fb) && fb.bunch === lotFor && fb.fixture === 'true'
          const old = fb.barns.find(r => r.slug === 'fixture-old'), thin = fb.barns.find(r => r.slug === 'fixture-thin')
          const why = `could not confirm the fixture barns on the bunch (header "${fb.ranch}", fixture ${fb.fixture}) — nothing judged`
          record(nOld, sure && !!old && old.price === null && old.noSale === 'No recent sale' && /^~[\d,]+ mi$/.test(old.miles) && /^last sale [A-Z][a-z]{2} \d{1,2}$/.test(old.date) && /30 days ago/.test(old.text) && old.perHead === '' && !/\$\d/.test(old.text),
            sure ? (old ? `"${old.text}"` : 'the old-sale fixture barn is not on the list') : why)
          record(nThin, sure && !!thin && thin.thin && /^\$[\d,]+\.\d{2}\/(cwt|head)$/.test(thin.price ?? '') && /^12 head sold/.test(thin.head) && thin.perHead === '' && !/a head/.test(thin.text),
            sure ? (thin ? `"${thin.text}"` : 'the 12-head fixture barn is not on the list') : why)
        }
      }

      // 5 — 320 wide: no sideways scroll, every tap target 48 px — the first screen with the fold open, and the bunch.
      {
        const n = await as(320, 700)
        const m320 = await read65(n.pg, '/markets', '[data-audit="markets-board"]')
        await n.pg.locator('[data-audit="markets-more-summary"]').first().click().catch(() => {})
        await n.pg.locator('[data-audit="markets-more"][data-open="true"]').first().waitFor({ timeout: 10_000 }).catch(() => {})
        const open320 = await n.pg.evaluate(MARKETS) as M65
        const opened = await n.pg.locator('[data-audit="markets-more"]').first().getAttribute('data-open').catch(() => null)
        const b320 = lotFor ? await read65(n.pg, `/markets?lot=${lotFor}`, '[data-audit="bunch-view"]') : null
        await n.c.close()
        const sure = isTest(m320) && m320.title === 'Markets' && opened === 'true' && !!b320 && b320.bunch === lotFor
        record('65: at 320 wide Markets does not scroll sideways and every tap target is 48 px — the first screen, the fold open, and the bunch',
          sure && m320.overflowX === 0 && open320.overflowX === 0 && b320!.overflowX === 0 && open320.small.length === 0 && b320!.small.length === 0,
          sure ? `overflow ${m320.overflowX}/${open320.overflowX}/${b320!.overflowX}px · small targets: ${[...open320.small, ...b320!.small].map(s => `${s.t} ${s.h}px`).join(' | ') || 'none'}` : `${cant65(m320)} (fold open: ${opened})`)
      }
      await first.close()
    }

    // ── Block 54b (ruling 1), second half: a held copy really refreshes ───────
    // Under a five-second hold the copy shelved earlier is long stale. Load
    // once: the page must serve the old copy AND say so — "read N min ago", and
    // (past eighteen holds, three hours on production) "This forecast is N min
    // old." Then nothing for twelve seconds — the quiet in which the old
    // refresh used to be cut off — and load again: the copy must be a NEWER
    // one, read just after the first load and not at the second, with both age
    // lines gone. Asserted on what is painted; the read time is beside it.
    if (ON_PRODUCTION) gap('54b (ruling 1): a stale forecast copy is served saying how old it is, and the refresh behind that load finishes on its own — the next load paints a newer copy with no age line', `the five-second hold: ${PUSHED}`)
    else {
      const wait = heldShelvedAt + 100_000 - Date.now()
      if (heldShelvedAt && wait > 0) await new Promise(r => setTimeout(r, wait))
      const hc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: { ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}), 'x-held-hold-s': '5' } })
      const hp = await hc.newPage()
      let store = 'unknown'
      const look = async () => {
        const at = Date.now()
        await hp.goto(`/?fips=${HELD_FIPS}`, { waitUntil: 'domcontentloaded' })
        const there = await hp.locator('[data-audit="morning-weather"]').waitFor({ state: 'visible', timeout: 25_000 }).then(() => true).catch(() => false)
        const fips = (await hp.locator('[data-audit="morning-public"]').getAttribute('data-fips').catch(() => null)) ?? ''
        const readAt = Date.parse((await hp.locator('[data-audit="morning-weather"]').getAttribute('data-read-at').catch(() => null)) ?? '')
        const asOf = ((await hp.locator('[data-audit="morning-asof"]').innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
        store = (await hp.locator('[data-audit="morning-weather"]').getAttribute('data-held-store').catch(() => null)) ?? 'unknown'
        const oldLine = (await hp.locator('[data-audit="morning-forecast-old"]').isVisible().catch(() => false)) ? ((await hp.locator('[data-audit="morning-forecast-old"]').innerText().catch(() => '')) ?? '').trim() : ''
        return { at, ok: there && fips === HELD_FIPS, readAt, asOf, oldLine }
      }
      const first = await look()
      await new Promise(r => setTimeout(r, 12_000))
      const second = await look()
      await hc.close()
      const sure = heldShelvedAt > 0 && first.ok && second.ok && Number.isFinite(first.readAt) && Number.isFinite(second.readAt)
      const behind = Math.round((second.readAt - first.at) / 1000)
      record('54b (ruling 1): a stale forecast copy is served saying how old it is, and the refresh behind that load finishes on its own — the next load paints a newer copy with no age line',
        sure && store === 'shared' && /read \d+ min ago/.test(first.asOf) && /^This forecast is \d+ min old\.$/.test(first.oldLine)
          && second.readAt > first.readAt && second.readAt < second.at - 3_000 && !/read \d+/.test(second.asOf) && second.oldLine === '',
        sure ? `copies kept in the ${store === 'shared' ? "platform's shared cache" : `${store} store — NOT the shared cache, so this proves one instance only`} · first load: "${first.asOf}" · "${first.oldLine}" (copy read ${Math.round((first.at - first.readAt) / 1000)} s before) · 12 s of nothing · second load: "${second.asOf}"${second.oldLine ? ` · "${second.oldLine}"` : ''} — its copy was read ${behind} s after the FIRST load began, ${Math.round((second.at - second.readAt) / 1000)} s before the second`
          : `could not confirm Custer County's morning page on both loads (shelved ${heldShelvedAt > 0}, first ${first.ok}, second ${second.ok}) — nothing judged`)
    }

    // ── Block 54c — news and prices arrive on time ─────────────────────────
    // News and Cattle each state an as-of. Then the same page with the clock a
    // check may push forward off production (x-held-age-h, nine days): the
    // headlines' age becomes a sentence and the sale's age is put in words.
    // No old row is written anywhere; production ignores the header, and a run
    // against production names that as a gap rather than passing.
    {
      const hdr = (extra: Record<string, string>) => ({ ...(BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}), ...extra })
      const read = async (extra: Record<string, string>, width = 390) => {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, extraHTTPHeaders: hdr(extra) })
        const pg = await c.newPage()
        await pg.goto(`/?fips=${HELD_FIPS}`, { waitUntil: 'domcontentloaded' })
        await pg.locator('[data-audit="morning-news"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
        await pg.locator('[data-audit="morning-cattle"]').waitFor({ state: 'visible', timeout: 25_000 }).catch(() => {})
        const txt = async (sel: string) => (await pg.locator(sel).first().isVisible().catch(() => false)) ? ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim() : ''
        const out = {
          fips: (await pg.locator('[data-audit="morning-public"]').getAttribute('data-fips').catch(() => null)) ?? '',
          rows: await pg.locator('[data-audit="morning-news-row"]').count(),
          newsAge: await txt('[data-audit="morning-news-age"]'),
          sale: (await pg.locator('[data-audit="morning-cattle"]').getAttribute('data-status').catch(() => null)) ?? '',
          barn: await txt('[data-audit="morning-barn"]'),
          saleAge: await txt('[data-audit="sale-age"]'),
          // Block 60: where the barn line and its age are painted, against the screen's own width.
          box: await pg.evaluate(`(function(){ var b = document.querySelector('[data-audit="morning-barn"]'); var a = document.querySelector('[data-audit="morning-sale-age"]'); if (!b || !a) return null; var rb = b.getBoundingClientRect(), ra = a.getBoundingClientRect(); return { left: Math.round(rb.left), right: Math.round(rb.right), ageRight: Math.round(ra.right), ageW: Math.round(ra.width), size: parseFloat(getComputedStyle(a).fontSize), days: a.getAttribute('data-days'), vw: window.innerWidth, wide: document.documentElement.scrollWidth } })()`) as { left: number; right: number; ageRight: number; ageW: number; size: number; days: string | null; vw: number; wide: number } | null,
        }
        await c.close()
        return out
      }
      const now = await read({})
      const sureNow = now.fips === HELD_FIPS && now.rows > 0
      record('54c (ruling 2): News states when its headlines were read, and Cattle names its sale date',
        sureNow && /^(Headlines read (just now|\d+ (min|hr) ago)|These headlines are \d+ (hr|days) old\.)$/.test(now.newsAge) && (now.sale !== 'ok' || /· [A-Z][a-z]{2} \d{1,2} · (today|yesterday|\d+ days ago)$/.test(now.barn)),
        sureNow ? `News: "${now.newsAge}" · Cattle (${now.sale}): "${now.barn || 'no sale to date'}"` : `could not confirm Custer County's morning page with headlines (fips "${now.fips}", ${now.rows} headlines) — nothing judged`)

      const late = await read({ 'x-held-age-h': '216' })
      const sureLate = late.fips === HELD_FIPS && late.rows > 0
      const pinned = /^These headlines are \d+ days old\.$/.test(late.newsAge)
      if (ON_PRODUCTION) gap('54c (ruling 2): with the snapshot nine days old the headlines still stand and say so in words, and the sale says how many days ago it was', `the clock nine days on: ${PUSHED}`)
      else record('54c (ruling 2): with the snapshot nine days old the headlines still stand and say so in words, and the sale says how many days ago it was',
        sureLate && pinned && (late.sale !== 'ok' || /^No sale reported since [A-Z][a-z]{2} \d{1,2}\.$/.test(late.saleAge)),
        !sureLate ? `could not confirm Custer County's morning page with headlines (fips "${late.fips}", ${late.rows} headlines) — nothing judged`
          : !pinned && !BYPASS ? `CAPABILITY GAP: ${BASE} ignores the clock a check may push (production does, by design) — the old-snapshot words were not seen here: "${late.newsAge}"`
          : `${late.rows} headlines · "${late.newsAge}" · Cattle (${late.sale}): "${late.saleAge || 'no sale to date'}"`)

      // ── Block 60 (ruling 3): the barn line says the sale's day AND its age, at 320 and 390, with no tap ──
      // Then the same page with the clock nine days on: "No sale reported since <day>." No old row is
      // written; production ignores the pushed clock, and there the nine-day half is a named gap.
      {
        const LINE = /^.+ · [A-Z][a-z]{2} \d{1,2} · (today|yesterday|\d+ days ago)$/
        const seenAt: string[] = [], wrong: string[] = []
        let anySale = false
        for (const width of [320, 390]) {
          const r = width === 390 ? now : await read({}, width)
          if (r.fips !== HELD_FIPS) { wrong.push(`${width}: could not confirm Custer County's morning page`); continue }
          if (r.sale !== 'ok') { seenAt.push(`${width}: no sale to date (${r.sale})`); continue }
          anySale = true
          const b = r.box
          if (!LINE.test(r.barn)) wrong.push(`${width}: "${r.barn}"`)
          else if (!b || b.ageW <= 0 || b.left < 0 || b.right > b.vw + 1 || b.ageRight > b.vw + 1 || b.wide > b.vw + 1 || b.size < 16) wrong.push(`${width}: the line is cut off or too small (${b ? `barn ${b.left}–${b.right}, age ends ${b.ageRight} of ${b.vw}, page ${b.wide} wide, ${b.size}px` : 'not measured'})`)
          else seenAt.push(`${width}: "${r.barn}"`)
        }
        record('60 (ruling 3): the morning cattle card carries the sale\'s day and its age on the barn\'s own line at 320 and 390, with no tap',
          wrong.length === 0 && anySale, wrong.length ? wrong.join(' · ') : anySale ? seenAt.join(' · ') : `CAPABILITY GAP: no reported sale for Custer County on ${BASE} right now (${seenAt.join(' · ')}) — the line was not seen`)
        const nineWrong: string[] = [], nineSeen: string[] = []
        let pushed = false
        for (const width of [320, 390]) {
          const r = width === 390 ? late : await read({ 'x-held-age-h': '216' }, width)
          if (r.fips !== HELD_FIPS || r.sale !== 'ok') { nineWrong.push(`${width}: no reported sale to read (${r.sale || 'page not confirmed'})`); continue }
          const days = Number(r.box?.days ?? NaN)
          if (days >= 9) pushed = true
          if (!/^No sale reported since [A-Z][a-z]{2} \d{1,2}\.$/.test(r.saleAge) || !/· \d+ days ago$/.test(r.barn)) nineWrong.push(`${width}: "${r.barn}" · "${r.saleAge || 'no line'}" (${Number.isFinite(days) ? days : '?'} days)`)
          else nineSeen.push(`${width}: "${r.barn}" · "${r.saleAge}"`)
        }
        if (ON_PRODUCTION) gap('60 (ruling 3): a report nine days older paints "No sale reported since <day>." at 320 and 390, with the age still on the barn line', `the clock nine days on: ${PUSHED}`)
        else record('60 (ruling 3): a report nine days older paints "No sale reported since <day>." at 320 and 390, with the age still on the barn line',
          nineWrong.length === 0 && pushed,
          nineWrong.length === 0 ? nineSeen.join(' · ') : !pushed && !BYPASS ? `CAPABILITY GAP: ${BASE} ignores the clock a check may push (production does, by design) — ${nineWrong.join(' · ')}` : nineWrong.join(' · '))

        // Markets: the head count beside feeder prices is the feeder report's, and says so.
        const mc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, extraHTTPHeaders: hdr({}) })
        const mp = await mc.newPage()
        await mp.goto(`/markets?fips=${HELD_FIPS}`, { waitUntil: 'domcontentloaded' })
        // Block 65: the reported-sale block is gone. What this check guards stands: a head count on
        // Markets is never a bare "N head" — receipts are inside "More" and nowhere else, and each
        // line there names the class it counts. Identity first: the board is on the page.
        const board = await mp.locator('[data-audit="markets-board"]').first().waitFor({ timeout: 45_000 }).then(() => true).catch(() => false)
        await mp.locator('[data-audit="markets-more"]').first().waitFor({ timeout: 25_000 }).catch(() => {})
        const rc = await mp.evaluate(`(function(){
          var main = document.querySelector('main'), more = document.querySelector('[data-audit="markets-more"]');
          var out = main ? main.cloneNode(true) : null;
          if (out) Array.from(out.querySelectorAll('[data-audit="markets-more"]')).forEach(function(n){ n.remove() });
          var lines = more ? Array.from(more.querySelectorAll('[data-audit="receipts-line"],[data-audit="receipts-total"]')).map(function(e){ return (e.textContent || '').replace(/\\s+/g, ' ').trim() }) : [];
          return { more: !!more, outside: out ? (out.textContent || '').replace(/\\s+/g, ' ') : '', lines: lines, everywhere: document.querySelectorAll('[data-audit="receipts-line"],[data-audit="receipts-total"]').length };
        })()`) as { more: boolean; outside: string; lines: string[]; everywhere: number }
        await mc.close()
        const sure = board && rc.more
        record('60 (ruling 3) / 65 (ruling 3): on Markets no head count stands bare beside a price — receipts are only inside "More", and every line there names the class it counts',
          sure && !/receipts/i.test(rc.outside) && rc.everywhere === rc.lines.length && rc.lines.every(l => /^((Feeder|Slaughter|Replacement) Cattle|Total) receipts: [\d,]+ head$/.test(l)),
          sure ? `outside "More": ${/receipts/i.test(rc.outside) ? 'RECEIPTS FOUND' : 'no receipts'} · inside: ${rc.lines.join(' | ') || 'no receipts this sale'}` : `could not confirm Markets for Custer County on ${BASE} (board ${board}, fold ${rc.more}) — nothing read`)
      }

      // The answer the browser lists read carries the same as-of.
      const nr = await fetch(`${BASE}/api/news?fips=${HELD_FIPS}&limit=3`, { headers: hdr({}) })
      const nj = await nr.json().catch(() => null) as { asOf?: string | null; items?: unknown[] } | null
      const asOfMs = Date.parse(nj?.asOf ?? '')
      record('54c (ruling 2): the headlines the county page and Markets load carry when they were read',
        nr.status === 200 && (nj?.items?.length ?? 0) > 0 && Number.isFinite(asOfMs) && asOfMs <= Date.now() + 60_000,
        `/api/news ${nr.status} · ${nj?.items?.length ?? 0} headlines · as of ${nj?.asOf ?? 'nothing'}`)

      // Every job route refuses a caller without the secret; with it, the watch names each job and its last good run.
      const routes = ['news-snapshot', 'mars-snapshot', 'national-beef-snapshot', 'snapshot-watch']
      const refused: string[] = []
      for (const r of routes) refused.push(`${r} ${(await fetch(`${BASE}/api/cron/${r}?dry=1`, { headers: hdr({}) })).status}`)
      record('54c (ruling 1): every snapshot route refuses a caller without the secret', refused.every(r => r.endsWith(' 401')), refused.join(' · '))
      const secret = process.env.CRON_SECRET
      if (!secret) record('54c (ruling 1): the hourly watch reads every snapshot job\'s last good run', false, 'CAPABILITY GAP: no CRON_SECRET in this run\'s environment — the watch was not called')
      else {
        const wr = await fetch(`${BASE}/api/cron/snapshot-watch`, { headers: hdr({ Authorization: `Bearer ${secret}` }) })
        const wj = await wr.json().catch(() => null) as { watch?: { job: string; last: string | null; overdue: boolean }[] } | null
        const w = wj?.watch ?? []
        record('54c (ruling 1): the hourly watch reads every snapshot job\'s last good run',
          wr.status === 200 && w.length === 3 && w.every(j => !!j.last),
          `${wr.status} · ${w.map(j => `${j.job} last ${j.last ?? 'never'}${j.overdue ? ' — OVERDUE' : ''}`).join(' · ') || 'no answer'}`)

        // The three jobs now on this scheduler: each reads its source from THIS deploy's network (a dry run — it fetches, parses and writes nothing).
        const dry = async (route: string) => {
          try {
            const r = await fetch(`${BASE}/api/cron/${route}?dry=1`, { headers: hdr({ Authorization: `Bearer ${secret}` }), signal: AbortSignal.timeout(150_000) })
            return { status: r.status, j: await r.json().catch(() => null) as { ok?: boolean; job?: string; error?: string; result?: Record<string, unknown> } | null }
          } catch (e) { return { status: 0, j: { error: e instanceof Error ? e.message : String(e) } as { ok?: boolean; job?: string; error?: string; result?: Record<string, unknown> } } }
        }
        const [dn, dm, db] = await Promise.all([dry('news-snapshot'), dry('mars-snapshot'), dry('national-beef-snapshot')])
        const nres = dn.j?.result as { dryRun?: boolean; feeds?: { id: string; ok: boolean; items: number }[]; rows?: number; written?: number } | undefined
        const feeds = nres?.feeds ?? []
        record('54c (PK\'s ruling): the hourly news job reads its feeds from here, without AgDaily, and a dry run writes nothing',
          dn.status === 200 && dn.j?.job === 'news-snapshot' && nres?.dryRun === true && nres.written === 0 && (nres.rows ?? 0) > 0 && feeds.length === 10 && !feeds.some(f => f.id === 'agdaily') && feeds.every(f => f.ok),
          dn.status === 200 ? `${nres?.rows ?? 0} headlines a run would bring in · ${feeds.filter(f => f.ok).length} of ${feeds.length} feeds answered${feeds.some(f => !f.ok) ? ` — NOT: ${feeds.filter(f => !f.ok).map(f => f.id).join(', ')}` : ''}` : `${dn.status} · ${dn.j?.error ?? 'no answer'}`)
        const mres = (dm.j?.result as { prices?: { dryRun?: boolean; barns?: { slug: string; ok: boolean; report_date?: string; rows?: number; err?: string }[]; written?: number } } | undefined)?.prices
        const barns = mres?.barns ?? []
        record('54c (PK\'s ruling): the weekday sale-report job reads every barn from here, and a dry run writes nothing',
          dm.status === 200 && dm.j?.job === 'mars-snapshot' && mres?.dryRun === true && mres.written === 0 && barns.length > 0 && barns.every(b => b.ok),
          dm.status === 200 ? barns.map(b => b.ok ? `${b.slug} ${b.report_date ?? ''} ${b.rows ?? 0} rows` : `${b.slug} FAILED: ${b.err ?? ''}`).join(' · ') : `${dm.status} · ${dm.j?.error ?? 'no answer'}`)
        const bres = db.j?.result as { dryRun?: boolean; sources?: { slug: string; ok: boolean; rows: number; err?: string }[]; rows?: number; written?: number } | undefined
        const srcs = bres?.sources ?? []
        record('54c (PK\'s ruling): the national beef job reads both reports from here, and a dry run writes nothing',
          db.status === 200 && db.j?.job === 'national-beef-snapshot' && bres?.dryRun === true && bres.written === 0 && srcs.length > 0 && srcs.every(x => x.ok),
          db.status === 200 ? srcs.map(x => x.ok ? `${x.slug} ${x.rows} rows` : `${x.slug} FAILED: ${x.err ?? ''}`).join(' · ') : `${db.status} · ${db.j?.error ?? 'no answer'}`)
      }
    }
    // ── Block 61 — the drought program reads right on January 1 ─────────────────────
    // Signed out, /weather/programs for Petroleum County. Identity first: the page's own
    // title, and the day it says it was drawn for (data-lfp-day) — pushed on a preview.
    {
      const NOTE = 'Estimate. Not confirmed by FSA. Your county office decides.'
      const HDR61: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
      // Handed to the page as text: tsx wraps a named function in a helper the page does not have.
      interface Seen61 { title: string; day: string; head: string; headYear: string; card: string; line: string; lineYear: string; lineOpen: string; tabs: string[]; money: string[]; dollars: { text: string; noted: boolean }[]; stray: string[]; shouted: number; side: number }
      const see61 = (pg: Page) => pg.evaluate<Seen61>(`(() => {
        const note = ${JSON.stringify(NOTE)}
        const t = function (el) { return ((el && el.innerText) || '').replace(/\\s+/g, ' ').trim() }
        const q = function (s) { return document.querySelector(s) }
        const head = q('[data-audit="lfp-loss-year"]')
        const line = q('[data-audit="lfp-year-line"]')
        const detail = q('#lfp-detail')?.cloneNode(true)
        detail?.querySelectorAll('[data-audit="lfp-money"]').forEach(n => n.remove())
        return {
          title: t(q('[data-audit="programs-title"]')),
          day: q('[data-audit="lfp-program-status"]')?.getAttribute('data-lfp-day') ?? '',
          head: t(head), headYear: head?.getAttribute('data-loss-year') ?? '',
          card: t(head?.closest('section')),
          line: t(line), lineYear: line?.getAttribute('data-loss-year') ?? '', lineOpen: line?.getAttribute('data-open') ?? '',
          tabs: Array.from(document.querySelectorAll('[data-audit="lfp-year-tabs"] button')).map(b => t(b)),
          money: Array.from(document.querySelectorAll('[data-audit="lfp-money"]')).map(m => t(m)),
          dollars: Array.from(document.querySelectorAll('[data-audit="lfp-dollar"]')).map(d => ({ text: t(d), noted: t(d.closest('[data-audit="lfp-money"]')).includes(note) })),
          stray: (detail?.textContent ?? '').match(/\\$\\s?\\d[\\d,.]*/g) ?? [],
          shouted: Array.from(document.querySelectorAll('[data-audit="lfp-not-confirmed"]')).filter(n => getComputedStyle(n).textTransform !== 'none' || !(n.textContent ?? '').includes(note)).length,
          side: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        }
      })()`)
      const open61 = async (width: number, day: string | null) => {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width, height: 844 }, locale: 'en-US', extraHTTPHeaders: { ...HDR61, ...(day ? { 'x-ranch-day': day } : {}) } })
        const pg = await c.newPage()
        await pg.goto('/weather/programs?fips=30069', { waitUntil: 'domcontentloaded' })
        await pg.locator('[data-audit="lfp-loss-year"]').first().waitFor({ timeout: 40_000 }).catch(() => {})
        const more = pg.locator('button[aria-controls="lfp-detail"]')
        for (let i = 0; i < 3 && (await more.count()) > 0 && (await pg.locator('[data-audit="lfp-year-line"]').count()) === 0; i++) {
          if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click().catch(() => {})
          await pg.locator('[data-audit="lfp-year-line"]').waitFor({ timeout: 12_000 }).catch(() => {})
        }
        return { c, pg }
      }
      const tab61 = async (pg: Page, year: number) => {
        const b = pg.locator('[data-audit="lfp-year-tabs"] button', { hasText: String(year) })
        if ((await b.count()) === 0) return false
        await b.first().click()
        return pg.waitForFunction(y => document.querySelector('[data-audit="lfp-year-line"]')?.getAttribute('data-loss-year') === y, String(year), { timeout: 10_000 }).then(() => true).catch(() => false)
      }
      // Every dollar has the line with it, as written; no dollar stands outside one; nothing runs off the side.
      const moneyWrong = (s: Seen61) => [
        ...s.dollars.filter(d => !d.noted).map(d => `${d.text} has no not-confirmed line`),
        ...(s.stray.length ? [`dollars outside a not-confirmed block: ${s.stray.slice(0, 4).join(' ')}`] : []),
        ...(s.shouted ? [`${s.shouted} not-confirmed line(s) not painted as written`] : []),
        ...(s.side > 0 ? [`${s.side} px of sideways scroll`] : []),
      ]

      // 1 — the real day, on any BASE.
      for (const width of [390, 320]) {
        const name = `61: Programs for Petroleum County names the loss year it is about, puts the not-confirmed line beside every dollar, and has no sideways scroll at ${width}`
        const { c, pg } = await open61(width, null)
        const s = await see61(pg)
        await c.close()
        const sure = /Petroleum/.test(s.title) && /^\d{4}-\d{2}-\d{2}$/.test(s.day) && Math.abs(Date.parse(s.day) - Date.now()) < 2 * 86_400_000
        const want = sure ? lfpYears(s.day).lead : null
        const wrong = want ? [
          ...(s.headYear === String(want.lossYear) && s.head.includes(`${want.lossYear} losses`) ? [] : [`the card is headed "${s.head}", not ${want.lossYear} losses`]),
          ...(s.lineYear === String(want.lossYear) && s.lineOpen === 'yes' ? [] : [`the year line reads "${s.line}"`]),
          ...(/meets the rule for \d+ monthly payment/.test(s.card) && s.dollars.length === 0 && !/rate is not posted|does not have the/.test(s.card) ? ['a county whose drought data meets the rule shows neither dollars nor a rate line'] : []),
          ...moneyWrong(s),
        ] : []
        record(name, sure && wrong.length === 0, !sure ? `could not confirm Petroleum County's Programs page for today (title "${s.title}", day "${s.day}") — nothing judged`
          : wrong.length ? wrong.join(' · ') : `day ${s.day} · "${s.head}" · ${s.dollars.length} dollar figure(s) [${s.dollars.map(d => d.text).join(', ')}], each with the line · tabs ${s.tabs.join('/')}`)
      }

      // 2 — Jan 2, 2027: still 2026, due March 1, 2027, not closed, and no 2027 dollars.
      for (const width of [390, 320]) {
        const name = `61 (ruling 1): on Jan 2, 2027 Programs still leads with 2026 losses, "March 1, 2027", never "closed", no 2027 dollars, the not-confirmed line beside every dollar, at ${width}`
        if (ON_PRODUCTION) { gap(name, `the day set to Jan 2, 2027: ${PUSHED}`); continue }
        const { c, pg } = await open61(width, '2027-01-02')
        const s = await see61(pg)
        const went = await tab61(pg, 2027)
        const n = await see61(pg)
        await c.close()
        const sure = /Petroleum/.test(s.title) && s.day === '2027-01-02'
        const wrong = [
          ...(s.headYear === '2026' && s.head.includes('2026 losses') ? [] : [`the card is headed "${s.head}"`]),
          ...(s.card.includes('March 1, 2027') ? [] : ['"March 1, 2027" is not on the card']),
          ...(s.lineYear === '2026' && s.lineOpen === 'yes' ? [] : [`the year line reads "${s.line}"`]),
          ...(/closed/i.test(s.card) ? [`"closed" is on the card: "${(s.card.match(/[^.]*closed[^.]*\./i) ?? [''])[0].slice(0, 100)}"`] : []),
          ...(s.dollars.length > 0 ? [] : ['no 2026 dollar figure to judge']),
          ...(s.money.every(m => /2026/.test(m) && !/2027/.test(m)) ? [] : ['a dollar block is not labelled 2026, or names 2027']),
          ...moneyWrong(s),
          ...(went && n.lineYear === '2027' ? [] : [`the 2027 tab did not open (tabs ${s.tabs.join('/')})`]),
          ...(n.money.some(m => /2027/.test(m)) ? ['a dollar block names 2027'] : []),
          ...(/2027 losses closed|2027 losses are closed/.test(n.card) ? ['2027 reads closed'] : []),
          ...moneyWrong(n),
        ]
        record(name, sure && wrong.length === 0, !sure ? `could not confirm Petroleum County's Programs page on Jan 2, 2027 (title "${s.title}", day "${s.day}") — nothing judged`
          : wrong.length ? wrong.join(' · ') : `day ${s.day} (pushed) · "${s.head}" · dollars [${s.dollars.map(d => d.text).join(', ')}] all 2026 · the 2027 tab says "${n.line}"`)
      }

      // 3 — Mar 2, 2027: 2026 reads closed, with the date it closed.
      {
        const name = '61 (ruling 1): on Mar 2, 2027 the 2026 tab reads "Applications for 2026 losses closed March 1, 2027." and 2027, which leads, shows no dollars'
        if (ON_PRODUCTION) gap(name, `the day set to Mar 2, 2027: ${PUSHED}`)
        else {
          const { c, pg } = await open61(390, '2027-03-02')
          const s = await see61(pg)
          const went = await tab61(pg, 2026)
          const o = await see61(pg)
          await c.close()
          const sure = /Petroleum/.test(s.title) && s.day === '2027-03-02'
          const wrong = [
            ...(s.headYear === '2027' ? [] : [`the card is headed "${s.head}"`]),
            ...(s.dollars.length === 0 && !/\$\s?\d/.test(s.card.split('Program Status')[0] ?? '') ? [] : [`2027 shows dollars: ${s.dollars.map(d => d.text).join(', ')}`]),
            ...(went && o.lineYear === '2026' && o.lineOpen === 'no' ? [] : [`the 2026 tab did not open as closed (tabs ${s.tabs.join('/')}, line "${o.line}")`]),
            ...(o.line.includes('Applications for 2026 losses closed March 1, 2027.') ? [] : [`the 2026 line reads "${o.line}"`]),
            ...(o.money.some(m => /2027 FSA rate|2027 losses/.test(m)) ? ['a dollar block is labelled 2027'] : []),
            ...moneyWrong(o),
          ]
          record(name, sure && wrong.length === 0, !sure ? `could not confirm Petroleum County's Programs page on Mar 2, 2027 (title "${s.title}", day "${s.day}") — nothing judged`
            : wrong.length ? wrong.join(' · ') : `day ${s.day} (pushed) · "${s.head}" · 2026 tab: "${o.line}"`)
        }
      }
    }

    // ── Block 74 — small fixes: wrong numbers and loose words ─────────────────
    // Read as painted. Identity first on every page: whose ranch, which county, which day.
    {
      const HDR74: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
      const txt = async (pg: Page, sel: string) => ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
      const SIDE = `(function(){ return document.documentElement.scrollWidth - window.innerWidth })()`
      const side: string[] = []
      const measure = async (pg: Page, what: string, landmark: string) => {
        for (const w of [320, 390]) {
          await pg.setViewportSize({ width: w, height: 844 })
          const there = await pg.locator(landmark).first().waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
          // A phone does not change width; this page just did. Leaflet and the charts take a moment to
          // lay out again (54 px for a third of a second, measured), so a width that is still over is
          // read again for two seconds before it counts.
          let over = await pg.evaluate(SIDE).catch(() => 999) as number
          for (let i = 0; i < 8 && over > 1; i++) { await pg.waitForTimeout(250); over = await pg.evaluate(SIDE).catch(() => 999) as number }
          if (!there) side.push(`${what} at ${w}: not on screen — nothing measured`)
          else if (over > 1) side.push(`${what} at ${w}: ${over} px`)
        }
        await pg.setViewportSize({ width: 390, height: 844 })
      }
      const { data: pet } = await admin.from('counties').select('fips, name, lat, lon').eq('fips', '30069').maybeSingle()
      const centre = pet as { fips: string; name: string; lat: number; lon: number } | null
      const pt = (lat: number, lon: number) => `${lat.toFixed(4)},${lon.toFixed(4)}`
      const sq74 = (lng: number, lat: number, d = 0.005) => [[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d], [lng - d, lat - d]]
      const FAR = { lat: 46.4, lon: -108.55 }   // about fifty miles south of Petroleum County's centre: another NWS grid cell
      const today74 = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Denver' })

      // The fixture: this run's own ranch gets a home county, three gauges at 0.30 each (A is read
      // twice, so it is the one with the most readings), and drawn ground far from the county centre.
      await admin.from('profiles').update({ home_county_fips: '30069' }).eq('id', userId)
      const gauge = async (letter: string, geometry: unknown = null) => {
        const { data } = await admin.from('places').insert({ user_id: userId, ranch_id: ranchId, name: `${PREFIX} ${letter}`, kind: 'pasture', ...(geometry ? { geometry, acres: 200 } : {}) }).select('id').single()
        return (data as { id: string } | null)?.id ?? ''
      }
      const gA = await gauge('home', { type: 'Polygon', coordinates: [sq74(FAR.lon, FAR.lat)] }), gB = await gauge('north'), gC = await gauge('creek')
      const rain = (place: string, inches: number, minutesAgo: number) => ({ id: randomUUID(), user_id: userId, ranch_id: ranchId, type: 'rain', ts: new Date(Date.now() - minutesAgo * 60_000).toISOString(), schema_version: 1, payload: { source: 'manual', inches, place_id: place, schema_version: 1 } })
      const { error: rainErr } = await admin.from('events').insert([rain(gA, 0.1, 9), rain(gA, 0.2, 8), rain(gB, 0.3, 7), rain(gC, 0.3, 6)])
      const seeded = !!gA && !!gB && !!gC && !rainErr && !!centre

      // 1 — rain is never added across gauges (ruling 1).
      {
        await page.goto('/ranch', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-audit="ranch-number-rain-open"]').waitFor({ timeout: 30_000 }).catch(() => {})
        const hdr = await txt(page, '[data-audit="header-ranch"]')
        const value = await txt(page, '[data-audit="ranch-number-rain-value"]'), word = await txt(page, '[data-audit="ranch-number-rain-word"]')
        await page.locator('[data-audit="ranch-number-rain-open"]').click().catch(() => {})
        const under = await txt(page, '[data-audit="ranch-number-rain-under"]')
        const others = await page.locator('[data-audit="rain-other-gauge"]').allInnerTexts().catch(() => [] as string[])
        const box = await txt(page, '[data-audit="ranch-numbers"]')
        await measure(page, 'Ranch with the rain number open', '[data-audit="ranch-number-rain-under"]')
        await page.goto('/weather', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-audit="read-rain-line"]').waitFor({ timeout: 45_000 }).catch(() => {})
        const title = await txt(page, '[data-audit="weather-title"]')
        const line = await txt(page, '[data-audit="read-rain-line"]')
        const beside = (await page.locator('[data-audit="read-rain-beside"]').allInnerTexts().catch(() => [] as string[])).map(b => b.replace(/\s+/g, ' ').trim())
        const reads = await txt(page, '[data-audit="weather-reads"]'), places = await txt(page, '[data-audit="rain-on-my-places"]')
        const sure = seeded && hdr.startsWith(PREFIX) && /Petroleum/.test(title)
        const wrong = [
          ...(value === '0.30"' ? [] : [`Ranch's rain number is "${value}"`]),
          ...(word.startsWith(`${PREFIX} home gauge`) ? [] : [`Ranch names "${word}"`]),
          ...(others.length === 2 && others.every(o => /0\.30"/.test(o) && o.includes(`last read ${today74}`)) ? [] : [`Ranch shows ${others.length} other gauges: ${others.map(o => o.replace(/\s+/g, ' ')).join(' | ')}`]),
          ...(/^SMOKE-FAST home gauge · 0\.30 in · normal (\d+\.\d\d|unknown)$/.test(line) ? [] : [`Weather's line reads "${line}"`]),
          ...(beside.length === 2 && beside.every(b => /gauge · 0\.30 in · last read /.test(b)) && beside.some(b => b.startsWith(`${PREFIX} north`)) && beside.some(b => b.startsWith(`${PREFIX} creek`)) ? [] : [`Weather shows beside it: ${beside.join(' | ') || 'nothing'}`]),
          ...([box, under, reads, places].some(t => /0\.90/.test(t)) ? ['0.90 is on the page'] : []),
          ...([under, line, ...beside].some(t => /added up|total|average/i.test(t)) ? ['the rain line says "added up", a total or an average'] : []),
        ]
        record('74 (ruling 1): three gauges at 0.30 are never 0.90 — one gauge is named against the normal on Ranch and on Weather, and the other two stand beside it with their own number and day',
          sure && wrong.length === 0, !sure ? `could not confirm this run's ranch with three gauges on Petroleum County's Weather (ranch "${hdr}", title "${title}", fixture ${seeded}${rainErr ? `, ${rainErr.message}` : ''}) — nothing judged`
            : wrong.length ? wrong.join(' · ') : `Ranch: ${value} ${word} · beside: ${others.map(o => o.replace(/\s+/g, ' ')).join(' | ')} · Weather: "${line}" · beside: ${beside.join(' | ')}`)
      }

      // 2 — the forecast is for the ranch's own spot (ruling 2). The page is still on /weather.
      {
        const scope = async (pg: Page, sel: string) => ({ text: await txt(pg, sel), scope: (await pg.locator(sel).first().getAttribute('data-scope').catch(() => null)) ?? '', point: (await pg.locator(sel).first().getAttribute('data-point').catch(() => null)) ?? '' })
        await page.locator('[data-audit="forecast-for"]').waitFor({ timeout: 45_000 }).catch(() => {})
        const title = await txt(page, '[data-audit="weather-title"]')
        const panel = await scope(page, '[data-audit="forecast-for"]'), week = await scope(page, '[data-audit="reads-for"]')
        await measure(page, 'Weather with the ranch forecast', '[data-audit="forecast-for"]')
        await page.goto('/today', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-audit="morning-weather-for"]').waitFor({ timeout: 45_000 }).catch(() => {})
        const card = { text: await txt(page, '[data-audit="morning-weather-for"]'), scope: (await page.locator('[data-audit="morning-weather"]').getAttribute('data-scope').catch(() => null)) ?? '', point: (await page.locator('[data-audit="morning-weather"]').getAttribute('data-point').catch(() => null)) ?? '' }
        await measure(page, 'Today with the ranch forecast', '[data-audit="morning-weather-for"]')
        const oc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: HDR74 })
        const op = await oc.newPage()
        await op.goto('/weather?fips=30069', { waitUntil: 'domcontentloaded' })
        await op.locator('[data-audit="forecast-for"]').waitFor({ timeout: 45_000 }).catch(() => {})
        const outTitle = await txt(op, 'main h1, [data-audit="weather-title"]')
        const out = await scope(op, '[data-audit="forecast-for"]')
        await measure(op, 'Weather signed out', '[data-audit="forecast-for"]')
        await oc.close()
        const far = pt(FAR.lat, FAR.lon), county = centre ? pt(centre.lat, centre.lon) : ''
        const sure = seeded && /Petroleum/.test(title) && far !== county
        const wrong = [
          ...(panel.text === 'For your ranch' && panel.scope === 'ranch' && panel.point === far ? [] : [`the forecast panel says "${panel.text}" for ${panel.point || 'no forecast'}`]),
          ...(week.text === 'For your ranch' && week.scope === 'ranch' && week.point === far ? [] : [`This week on my ground says "${week.text}" for ${week.point || 'no forecast'}`]),
          ...(card.text === 'For your ranch' && card.scope === 'ranch' && card.point === far ? [] : [`the morning card says "${card.text}" for ${card.point || 'no forecast'}`]),
          ...(out.text === 'For Petroleum County' && out.scope === 'county' && out.point === county ? [] : [`signed out it says "${out.text}" for ${out.point || 'no forecast'} (county centre ${county}, title "${outTitle.slice(0, 40)}")`]),
        ]
        record('74 (ruling 2): a ranch with its own spot far from the county centre reads that point\'s forecast and says "For your ranch" on the forecast panel, This week on my ground and the morning card; signed out it is "For Petroleum County" at the county centre',
          sure && wrong.length === 0, !sure ? `could not confirm this run's ranch on Petroleum County's Weather with ground at ${far} (title "${title}", fixture ${seeded}) — nothing judged`
            : wrong.length ? wrong.join(' · ') : `ranch ground ${far} · panel, week and morning card all "${panel.text}" at ${panel.point} · signed out "${out.text}" at ${out.point}`)

        // The same NWS grid cell is one forecast: ground drawn at the county centre asks for the county's point, and still says the ranch.
        if (centre) await admin.from('places').update({ geometry: { type: 'Polygon', coordinates: [sq74(centre.lon + 0.002, centre.lat + 0.002, 0.001)] } }).eq('id', gA)
        await page.goto('/weather', { waitUntil: 'domcontentloaded' })
        await page.locator('[data-audit="forecast-for"]').waitFor({ timeout: 45_000 }).catch(() => {})
        const same = await scope(page, '[data-audit="forecast-for"]')
        record('74 (ruling 2): ground in the same NWS grid cell as the county centre is one forecast, not two — the county\'s point is the one read, and it still says "For your ranch"',
          sure && same.text === 'For your ranch' && same.scope === 'ranch' && same.point === county,
          sure ? `"${same.text}" (${same.scope}) read at ${same.point || 'no forecast'} · county centre ${county}` : 'could not confirm the fixture — nothing judged')
      }
      await admin.from('events').delete().eq('ranch_id', ranchId).eq('type', 'rain')
      await admin.from('places').delete().in('id', [gA, gB, gC].filter(Boolean))
      await admin.from('profiles').update({ home_county_fips: null }).eq('id', userId)

      // 3 — drought wording never speaks for FSA (ruling 4): Programs and the county page for Petroleum County.
      {
        const FORBID = /You.re triggered|signup is open|Don.t wait|Tier \d triggered|payments? triggered|✓ triggered/i
        const seen: { path: string; title: string; day: string; text: string; ask: string }[] = []
        for (const path of ['/weather/programs?fips=30069', '/dashboard?fips=30069']) {
          const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: HDR74 })
          const pg = await c.newPage()
          await pg.goto(path, { waitUntil: 'domcontentloaded' })
          await pg.locator('[data-audit="lfp-loss-year"]').first().waitFor({ timeout: 40_000 }).catch(() => {})
          const more = pg.locator('button[aria-controls="lfp-detail"]')
          for (let i = 0; i < 3 && (await more.count()) > 0 && (await pg.locator('[data-audit="lfp-year-line"]').count()) === 0; i++) {
            if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click().catch(() => {})
            await pg.locator('[data-audit="lfp-year-line"]').waitFor({ timeout: 12_000 }).catch(() => {})
          }
          const day = (await pg.locator('[data-lfp-day]').first().getAttribute('data-lfp-day').catch(() => null)) ?? ''
          seen.push({ path, title: await txt(pg, 'main h1, [data-audit="weather-title"]'), day, text: await txt(pg, 'main'), ask: (await pg.locator('[data-audit="lfp-ask-fsa"]').count()) > 0 ? await txt(pg, '[data-audit="lfp-ask-fsa"]') : '' })
          await measure(pg, path, '[data-audit="lfp-loss-year"]')
          await c.close()
        }
        const prog = seen[0]
        const sure = seen.every(x => /Petroleum/.test(x.title + x.text.slice(0, 400))) && /^\d{4}-\d{2}-\d{2}$/.test(prog.day)
        const lead = sure ? lfpYears(prog.day).lead : null
        const due = lead?.deadline ? fmtDeadlineLong(lead.deadline.deadline) : null
        const wrong = lead ? [
          ...seen.filter(x => FORBID.test(x.text)).map(x => `${x.path} still says "${(FORBID.exec(x.text) ?? [''])[0]}"`),
          ...(due && !prog.text.includes(due) ? [`Programs does not carry ${due}`] : []),
          ...seen.filter(x => x.ask && x.ask !== askFsaWords(lead)).map(x => `${x.path} asks "${x.ask}"`),
        ] : []
        record('74 (ruling 4): Programs and the county page for Petroleum County never say "You\'re triggered", "signup is open now" or "Don\'t wait", and Programs carries the due date lfpYears() holds',
          sure && wrong.length === 0, !sure ? `could not confirm Petroleum County's Programs page (title "${prog.title}", day "${prog.day}") — nothing judged`
            : wrong.length ? wrong.join(' · ') : `day ${prog.day} · ${lead!.lossYear} losses · due ${due ?? 'no date on file'} on the page · ${seen.some(x => x.ask) ? `ask line "${seen.find(x => x.ask)!.ask}"` : 'the county does not meet the rule today, so no ask line is painted'}`)
      }

      // 4 — the county picked on the front page carries into setup (F-006). A signed-in person with no ranch;
      //     the phone remembers Petroleum the way the front page's picker leaves it (the county cookie).
      {
        await admin.auth.admin.createUser({ email: SETUP_EMAIL, email_confirm: true, user_metadata: { smoke: true } })
        const sl = await admin.auth.admin.generateLink({ type: 'magiclink', email: SETUP_EMAIL })
        const sc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: HDR74 })
        await sc.addCookies([{ name: 'dryline_county', value: '30069', url: BASE }])
        const sp = await sc.newPage()
        await sp.goto(`/auth/callback?token_hash=${sl.data?.properties?.hashed_token}&type=magiclink&next=/setup`, { waitUntil: 'domcontentloaded' }).catch(() => {})
        await sp.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
        await sp.goto('/setup', { waitUntil: 'domcontentloaded' }).catch(() => {})
        await sp.locator('[data-audit="setup-form"]').waitFor({ timeout: 25_000 }).catch(() => {})
        const path = new URL(sp.url()).pathname
        const h1 = await txt(sp, 'main h1')
        const county = await txt(sp, '[data-audit="setup-county"]'), fips = (await sp.locator('[data-audit="setup-county"]').getAttribute('data-fips').catch(() => null)) ?? ''
        const asks = await sp.locator('[data-audit="setup-county-search"]').count()
        const form = await txt(sp, '[data-audit="setup-form"]')
        await measure(sp, 'setup', '[data-audit="setup-form"]')
        await sc.close()
        const sure = path === '/setup' && h1 === 'Name your ranch'
        record('74 (F-006): setup, after Petroleum was picked on the front page, starts on Petroleum — it does not ask again and names no other county',
          sure && fips === '30069' && /^Petroleum/.test(county) && asks === 0 && !/Fergus/.test(form),
          sure ? `county "${county}" (${fips || 'none'}) · search boxes ${asks}` : `could not confirm the setup screen for a signed-in person with no ranch (landed on ${path}, h1 "${h1}") — nothing judged`)
      }

      // 5 — a bunch's place carries its age (F-038), its worth names the row it was priced from (F-039), and the
      //     opened bunch says what $1 per cwt is worth on it (ruling 7). Read on the Test Ranch as its owner, read-only.
      {
        const tc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: HDR74 })
        const tp = await tc.newPage()
        const tl = await admin.auth.admin.generateLink({ type: 'magiclink', email: 'kiehl.preston+testranch@gmail.com' })
        await tp.goto(`/auth/callback?token_hash=${tl.data?.properties?.hashed_token}&type=magiclink&next=/markets`, { waitUntil: 'domcontentloaded' }).catch(() => {})
        await tp.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
        const { data: tr } = await admin.from('ranches').select('id').eq('name', 'Test Ranch').maybeSingle()
        const { data: tlots } = tr ? await admin.from('herd_lots').select('id, name, head_count, avg_weight, weight_unit, class').eq('ranch_id', (tr as { id: string }).id).eq('class', 'steers').is('retired_at', null).not('avg_weight', 'is', null).limit(1) : { data: null }
        const lot = ((tlots ?? []) as { id: string; name: string | null; head_count: number; avg_weight: number; weight_unit: string }[])[0] ?? null
        await tp.goto('/markets', { waitUntil: 'domcontentloaded' })
        const ranch = ((await tp.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => tp.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
        await tp.locator('[data-audit="markets-total-block"], [data-audit="markets-barn"], [data-audit="markets-barn-none"]').first().waitFor({ timeout: 40_000 }).catch(() => {})
        const first = await txt(tp, 'main')
        const rowsFrom = (await tp.locator('[data-audit="bunch-row"][data-priced="true"]').count()), rowsNamed = await tp.locator('[data-audit="bunch-priced-from"]').count()
        await measure(tp, 'Markets', 'main')
        let per = '', from = '', worth = ''
        if (lot) {
          await tp.goto(`/markets?lot=${lot.id}`, { waitUntil: 'domcontentloaded' })
          await tp.locator('[data-audit="bunch-view"]').waitFor({ timeout: 40_000 }).catch(() => {})
          per = await txt(tp, '[data-audit="bunch-per-cwt"]'); from = await txt(tp, '[data-audit="bunch-view-priced-from"]'); worth = await txt(tp, '[data-audit="bunch-view-worth"]')
          await measure(tp, 'an opened bunch', '[data-audit="bunch-view"]')
        }
        await tp.goto('/ranch/cattle', { waitUntil: 'domcontentloaded' })
        await tp.locator('[data-audit="lot-row"]').first().waitFor({ timeout: 30_000 }).catch(() => {})
        const wheres = (await tp.locator('[data-audit="lot-where"]').allInnerTexts().catch(() => [] as string[])).map(w => w.replace(/\s+/g, ' ').trim())
        await measure(tp, 'Cattle', '[data-audit="lot-row"]')
        await tc.close()
        const sure = /Test Ranch/i.test(ranch) && !!lot
        const priced = /\$\s?\d/.test(worth)
        const want = lot ? Math.round(lot.head_count * ((lot.weight_unit === 'cwt' ? lot.avg_weight * 100 : lot.avg_weight) / 100)) : 0
        const wrong = sure ? [
          ...(/per cwt is/.test(first) ? ['the first Markets screen carries the $1-per-cwt line'] : []),
          // Block 66 (carried from 74): the first screen's rows are two lines — the priced-from line is in the opened bunch only.
          ...(rowsNamed === 0 ? [] : [`${rowsNamed} of ${rowsFrom} rows on the first Markets screen still carry the priced-from line`]),
          ...(priced && per !== `Every $1 per cwt is $${want.toLocaleString('en-US')} on this bunch.` ? [`the opened bunch says "${per}" (${lot!.head_count} head at ${lot!.avg_weight} ${lot!.weight_unit} is $${want.toLocaleString('en-US')})`] : []),
          ...(priced && !/^Priced from (\d[\d,]*–\d[\d,]* lb|class average)( · \d[\d,]* head)?$/.test(from) ? [`the opened bunch is priced from "${from}"`] : []),
          ...(wheres.every(w => /^Last recorded at .+, ([A-Z][a-z]{2} \d{1,2}(, \d{4})?|no date recorded)$/.test(w) || !/^(At|Last recorded at) /.test(w)) && !wheres.some(w => /^At /.test(w)) ? [] : [`a bunch's place reads "${wheres.find(w => !/^Last recorded at .+, ([A-Z][a-z]{2} \d{1,2}(, \d{4})?|no date recorded)$/.test(w)) ?? ''}"`]),
        ] : []
        const name = '74 (ruling 7, F-038, F-039): on the Test Ranch an opened bunch says what $1 per cwt is worth on it and the row it was priced from, the first Markets screen carries neither line, and every bunch\'s place reads "Last recorded at …" with its day'
        if (sure && !priced) gap(name, `the Test Ranch's steers have no price at their barn today ("${worth}") — the per-cwt line and the priced-from line could not be read`)
        else record(name, sure && wrong.length === 0, !sure ? `could not confirm the Test Ranch and its steers (header says "${ranch}", steers ${lot ? 'found' : 'not found'}) — nothing read`
          : wrong.length ? wrong.join(' · ') : `"${per}" · "${from}" · ${rowsNamed} priced-from lines on the first screen's ${rowsFrom} priced rows · places: ${wheres.slice(0, 3).join(' | ')}`)
      }

      // 6 — nothing touched runs off the side at 320 or 390. /pilot is measured here; the rest were measured as each was on screen.
      {
        const c = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', extraHTTPHeaders: HDR74 })
        const pg = await c.newPage()
        await pg.goto('/pilot', { waitUntil: 'domcontentloaded' })
        await measure(pg, '/pilot', '[data-audit="pilot-stop"]')
        await c.close()
        record('74: no sideways scroll at 320 or 390 on any surface this block touched — Ranch, Weather, Today, Programs, the county page, setup, Markets, an opened bunch, Cattle, /pilot',
          side.length === 0, side.length ? side.join(' · ') : 'eleven surfaces, both widths')
      }
    }

    // ── Block 66 — the usual: set the feeding once, record only what changed ──
    // Its own person and ranch, so no other section's feeding is in its arithmetic. Read as painted;
    // identity first on every page (whose ranch). 700 counted twenty days ago, 7 a day set that day.
    {
      const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
      const txt = async (pg: Page, sel: string) => ((await pg.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
      const SIDE = `(function(){ return document.documentElement.scrollWidth - window.innerWidth })()`
      const denver = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(new Date(ms))
      const monthDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
      const DAY = 86_400_000
      // PK, Dec 19: a run-out is whole days from the RANCH's own day. The date this section expects is worked here from
      // the ranch's day and the painted on-hand number, and the painted line must be exactly it — a UTC day or a day
      // gained at the time change is one day off and reads red.
      const runsOut = (onHand: number, perDay: number) => {
        const [y, m, d] = denver(Date.now()).split('-').map(Number)
        const on = new Date(Date.UTC(y, m - 1, d + Math.floor(onHand / perDay), 12))
        return `Runs out around ${on.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} at the usual, 7.0 bales/day.`
      }
      const then = Date.now() - 20 * DAY
      const counted = denver(then), stopped = denver(then + 14 * DAY)
      const BUNCH = `${PREFIX} Heavy cows`
      const uLot = randomUUID()
      let uid = '', uRanch = '', seedErr = ''
      {
        const { data: u, error } = await admin.auth.admin.createUser({ email: USUAL_EMAIL, email_confirm: true, user_metadata: { smoke: true } })
        uid = u?.user?.id ?? ''
        seedErr = error?.message ?? ''
        if (uid) {
          await admin.from('profiles').upsert({ id: uid, email: USUAL_EMAIL, home_county_fips: '30069' })
          const { data: r, error: rErr } = await admin.from('ranches').insert({ name: `${PREFIX} usual ranch` }).select('id').single()
          uRanch = (r as { id: string } | null)?.id ?? ''
          const at = new Date(then).toISOString()
          const steps = uRanch ? [
            await admin.from('ranch_members').insert({ ranch_id: uRanch, user_id: uid, role: 'owner' }),
            await admin.from('herd_lots').insert({ id: uLot, ranch_id: uRanch, class: 'cows', name: BUNCH, head_count: 300, avg_weight: 1300, weight_unit: 'lb', created_by: uid, updated_by: uid }),
            await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: uRanch, type: 'head_count_set', ts: at, schema_version: 1, payload: { lot_id: uLot, reason: 'created', source: 'manual', head_after: 300 } }),
            await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: uRanch, device_id: null, type: 'hay_inventory', ts: at, schema_version: 1, payload: { source: 'manual', schema_version: 1, place_id: null, bales: 700, as_of: counted } }),
            await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: uRanch, device_id: null, type: 'usual_feeding', ts: new Date(then + 60_000).toISOString(), schema_version: 1, payload: { source: 'manual', schema_version: 1, herd_lot_id: uLot, bales: 7, every: 1, from: counted, head_at: 300 } }),
          ] : []
          seedErr = [seedErr, rErr?.message, ...steps.map(x => x.error?.message)].filter(Boolean).join(' · ')
        }
      }
      const uc = await browser.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, locale: 'en-US', timezoneId: 'America/Denver', extraHTTPHeaders: HDR })
      const up = await uc.newPage()
      const link = await admin.auth.admin.generateLink({ type: 'magiclink', email: USUAL_EMAIL })
      await up.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/today`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await up.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      const whose = async () => ((await up.locator('[data-audit="header-ranch"]').first().waitFor({ timeout: 25_000 }).then(() => up.locator('[data-audit="header-ranch"]').first().innerText()).catch(() => '')) ?? '').trim()
      const mine = (r: string) => r.includes(`${PREFIX} usual ranch`)
      const notMine = (r: string) => `could not confirm the ranch (header says "${r}"${seedErr ? `; fixture: ${seedErr.slice(0, 100)}` : ''}) — nothing read`
      const sent = async (label: RegExp, ms = 30_000) => {
        const t0 = Date.now()
        while (Date.now() - t0 < ms) {
          const state = await up.evaluate(`(function(){ try { var a = JSON.parse(localStorage.getItem('dryline_outbox_v1') || '[]'); return a.map(function(i){ return i.label + '|' + i.state + '|' + (i.lastError || '') }) } catch (e) { return [] } })()`).catch(() => []) as string[]
          const hit = state.find(x => label.test(x.split('|')[0]))
          if (hit && hit.split('|')[1] === 'synced') return 'Sent'
          if (hit && hit.split('|')[1] === 'failed') return `Couldn't send — ${hit.split('|')[2]}`
          await up.waitForTimeout(400)
        }
        return 'never sent'
      }
      const standing = async (type: string) => ((await admin.from('events').select('id, user_id, payload').eq('ranch_id', uRanch).eq('type', type).is('deleted_at', null).is('superseded_by', null).is('voided_at', null)).data ?? []) as { id: string; user_id: string; payload: Record<string, unknown> }[]
      const today = async () => { await up.goto('/today', { waitUntil: 'domcontentloaded' }); const r = await whose(); await up.locator('[data-audit="feeding-card"]').waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {}); return r }
      const hay = async () => { await up.goto('/ranch/hay', { waitUntil: 'domcontentloaded' }); const r = await whose(); await up.locator('[data-audit="usual-section"]').waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {}); return r }

      // 1 — nobody has touched it for twenty days: the number stopped on day fourteen and says so; no run-out date.
      {
        const r = await today()
        const ask = await txt(up, '[data-audit="usual-ask-line"]'), kind = await up.locator('[data-audit="usual-ask"]').first().getAttribute('data-kind').catch(() => null)
        const place = await txt(up, '[data-audit="place-on-hand"]')
        const r2 = await hay()
        const number = await txt(up, '[data-audit="hay-on-hand-number"]')
        await up.locator('[data-audit="hay-details"] summary, [data-audit="hay-details"] button').first().click({ timeout: 8_000 }).catch(() => {})
        const runOut = await txt(up, '[data-audit="hay-run-out"]'), hayAsk = await txt(up, '[data-audit="hay-usual-ask"] [data-audit="usual-ask-line"]')
        const want = `602 on ${monthDay(stopped)}. Still feeding 7 to ${BUNCH}?`
        record('66 (ruling 2b): twenty quiet days — the hay number stopped fourteen days on and says so on Today and the hay page, with no run-out date',
          mine(r) && mine(r2) && ask === want && kind === 'stalled' && hayAsk === want && /^about 602/.test(number) && /^about 602 bales on hand as of /.test(place) && !/Runs out/.test(runOut),
          !mine(r) || !mine(r2) ? notMine(r || r2) : `Today "${ask}" (${kind}) · place "${place}" · hay page "${number}" · "${hayAsk}" · run-out line "${runOut || 'none'}"`)

        // Still right fills the gap at the usual: nineteen days, 700 − 133 = 567, and the run-out is back.
        await today()
        await up.locator('[data-audit="usual-still-right"]').first().click({ timeout: 10_000 }).catch(() => {})
        const state = await sent(/^Still right$/)
        const oks = await standing('usual_ok'), fed = await standing('hay_fed')
        await hay()
        const after = await txt(up, '[data-audit="hay-on-hand-number"]')
        await up.locator('[data-audit="hay-details"] summary, [data-audit="hay-details"] button').first().click({ timeout: 8_000 }).catch(() => {})
        const back = await txt(up, '[data-audit="hay-run-out"]')
        record('66 (ruling 2b): Still right fills the gap at the usual (about 567), is kept with who, makes no feeding, and the run-out day is back at the usual',
          state === 'Sent' && oks.length === 1 && oks[0].user_id === uid && fed.length === 0 && /^about 567/.test(after) && back === runsOut(567, 7) && (await up.locator('[data-audit="usual-ask"]').count()) === 0,
          `Still right: ${state} · ${oks.length} kept · ${fed.length} feedings · hay page "${after}" · "${back}" · 567 ÷ 7 = 81 whole days from the ranch's ${denver(Date.now())} wants "${runsOut(567, 7)}"`)
      }

      // 2 — the row, painted at 390 and 320, above weather, cattle and news; no repeat row beside it.
      {
        const seen: string[] = []
        let r = ''
        for (const w of [390, 320]) {
          await up.setViewportSize({ width: w, height: 844 })
          r = await today()
          await up.locator('[data-audit="morning-news"], [data-audit="morning-cattle"], [data-audit="morning-weather"]').first().waitFor({ timeout: 25_000 }).catch(() => {})
          const row = up.locator(`[data-audit="usual-row"][data-lot="${uLot}"]`)
          const title = await txt(up, `[data-audit="usual-row"][data-lot="${uLot}"] [data-audit="usual-title"]`), words = await txt(up, `[data-audit="usual-row"][data-lot="${uLot}"] [data-audit="usual-words"]`)
          const buttons = (await row.locator('[data-audit="usual-buttons"] button').allInnerTexts().catch(() => [] as string[])).map(b => b.trim())
          const boxes = await row.locator('[data-audit="usual-buttons"] button').evaluateAll(els => els.map(e => { const b = e.getBoundingClientRect(); return { h: Math.round(b.height), right: Math.round(b.right), clipped: e.scrollWidth > e.clientWidth + 1 } })).catch(() => [] as { h: number; right: number; clipped: boolean }[])
          const over = await up.evaluate(SIDE).catch(() => 999) as number
          const y = await up.evaluate(`(function(){ var y = function(s){ var e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().top + window.scrollY) : null }; return { water: y('[data-audit="water-watch"]'), feeding: y('[data-audit="feeding-card"]'), weather: y('[data-audit="morning-weather"]'), cattle: y('[data-audit="morning-cattle"]'), news: y('[data-audit="morning-news"]') } })()`).catch(() => null) as { water: number | null; feeding: number | null; weather: number | null; cattle: number | null; news: number | null } | null
          const below = y ? [y.weather, y.cattle, y.news].filter((v): v is number => v != null) : []
          const repeats = await up.locator(`[data-audit="repeat-row"][data-lot="${uLot}"]`).count()
          if (title !== `7 bales · ${BUNCH}`) seen.push(`${w}: the row's first line reads "${title}"`)
          if (words !== 'The usual') seen.push(`${w}: its second line reads "${words}"`)
          if (buttons.join(' · ') !== 'Fed · Changed · Skipped') seen.push(`${w}: the buttons read "${buttons.join(' · ')}"`)
          if (boxes.some(b => b.h < 48 || b.right > w || b.clipped)) seen.push(`${w}: a button is short, cut off or past the edge (${boxes.map(b => `${b.h}px to ${b.right}${b.clipped ? ' clipped' : ''}`).join(', ')})`)
          if (over > 1) seen.push(`${w}: ${over} px of sideways scroll`)
          if (!y || y.feeding == null || below.length === 0 || below.some(v => v < y.feeding!)) seen.push(`${w}: the feeding rows are not above weather, cattle and news (${JSON.stringify(y)})`)
          if (y && y.water != null && y.feeding != null && y.water > y.feeding) seen.push(`${w}: water sits below the feeding rows`)
          if (repeats > 0) seen.push(`${w}: a repeat row shows beside the usual's row`)
          if (/late|missed|waiting|not confirmed/i.test(await txt(up, '[data-audit="feeding-card"]'))) seen.push(`${w}: the row says late, missed, waiting or not confirmed`)
        }
        await up.setViewportSize({ width: 390, height: 844 })
        const place = await txt(up, '[data-audit="place-on-hand"]')
        if (!/^about 567 bales on hand/.test(place)) seen.push(`Your place reads "${place}"`)
        record('66 (ruling 3 · Today\'s order): the usual\'s row reads "7 bales · bunch / The usual / Fed · Changed · Skipped" at 390 and 320, above weather, cattle and news, with no repeat row, and the place says about',
          mine(r) && seen.length === 0, !mine(r) ? notMine(r) : seen.length ? seen.join(' · ') : `both widths · place "${place}"`)
      }

      // 3 — Skipped is one tap with the strip's ten-second Undo; Undo leaves no skip standing.
      {
        const r = await today()
        const row = up.locator(`[data-audit="usual-row"][data-lot="${uLot}"]`)
        await row.locator('[data-audit="usual-skipped"]').click({ timeout: 10_000 }).catch(() => {})
        const strip = up.locator('[data-audit="undo-strip"]')
        const up1 = await strip.waitFor({ state: 'visible', timeout: 5_000 }).then(() => true).catch(() => false)
        const said = (await strip.innerText().catch(() => '')).replace(/\s+/g, ' ').trim(), wordsNow = await txt(up, `[data-audit="usual-row"][data-lot="${uLot}"] [data-audit="usual-words"]`)
        const hit = await up.evaluate(`(function(){ var b = document.querySelector('[data-audit="undo-button"]'); if (!b) return 'no Undo button'; var r = b.getBoundingClientRect(); var e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && (e === b || b.contains(e)) ? 'the Undo button' : (e ? (e.getAttribute('data-audit') || e.tagName) : 'nothing') })()`).catch(() => 'not read') as string
        await up.waitForTimeout(1_500)   // long enough for the skip to have left the phone, so Undo is the record's, not only the phone's
        await up.locator('[data-audit="undo-button"]').click({ timeout: 5_000 }).catch(() => {})
        const undone = await strip.getAttribute('data-state', { timeout: 8_000 }).catch(() => null)
        await up.waitForFunction(`(function(){ var s = document.querySelector('[data-audit="undo-strip"]'); return !s || s.getAttribute('data-state') === 'undone' || s.getAttribute('data-state') === 'failed' })()`, undefined, { timeout: 10_000 }).catch(() => {})
        const end = (await strip.innerText().catch(() => '')).replace(/\s+/g, ' ').trim()
        const skips = await standing('feed_skipped')
        const wordsAfter = await txt(up, `[data-audit="usual-row"][data-lot="${uLot}"] [data-audit="usual-words"]`)
        record('66 (ruling 3): Skipped is one tap — the strip says "Skipped" with Undo and nothing covers it, the row says "Skipped today"; Undo leaves no skip standing and the row is the usual again',
          mine(r) && up1 && /^Skipped · /.test(said) && /Undo/.test(said) && hit === 'the Undo button' && wordsNow === 'Skipped today' && skips.length === 0 && wordsAfter === 'The usual',
          !mine(r) ? notMine(r) : `strip "${said}" · a tap on Undo lands on ${hit} · row "${wordsNow}" → "${wordsAfter}" · after Undo: "${end || undone || 'gone'}" · ${skips.length} skip(s) standing`)
      }

      // 4 — Changed opens the feed sheet with the bales in "Total fed today"; the receipt offers both; the row becomes who · time · bales.
      {
        const r = await today()
        await up.locator(`[data-audit="usual-row"][data-lot="${uLot}"] [data-audit="usual-changed"]`).click({ timeout: 10_000 }).catch(() => {})
        const sheet = up.locator('[data-audit="record-sheet"]')
        const open = await sheet.locator('form').waitFor({ timeout: 10_000 }).then(() => true).catch(() => false)
        const box = sheet.getByLabel('Total fed today')
        const labelled = await box.count() > 0, filled = await box.first().inputValue().catch(() => '')
        await box.first().fill('9').catch(() => {})
        await sheet.locator('button[type="submit"]').first().click({ timeout: 8_000 }).catch(() => {})
        const state = await sent(/^Fed 9 bales/)
        const offer = up.locator('[data-audit="make-usual"]').first()
        await offer.waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
        const offered = (await offer.locator('button').allInnerTexts().catch(() => [] as string[])).map(b => b.trim()).join(' · ')
        await offer.locator('[data-audit="usual-just-today"]').click({ timeout: 5_000 }).catch(() => {})
        const fed = await standing('hay_fed')
        await today()
        const lead = up.locator(`[data-audit="repeat-row"][data-lot="${uLot}"] [data-audit="fed-today"]`)
        const led = await lead.waitFor({ state: 'visible', timeout: 25_000 }).then(() => true).catch(() => false)
        const again = await txt(up, `[data-audit="repeat-row"][data-lot="${uLot}"] [data-audit="repeat-now"]`), who = await txt(up, `[data-audit="repeat-row"][data-lot="${uLot}"] [data-audit="fed-today-who"]`)
        const still = await up.locator(`[data-audit="usual-row"][data-lot="${uLot}"]`).count()
        record('66 (ruling 3): Changed opens "Total fed today" with the usual in it; saving records that day, the receipt offers "Just today" and "Make this the usual", and the row becomes who · time · bales with Feed again',
          mine(r) && open && labelled && filled === '7' && state === 'Sent' && offered === 'Just today · Make this the usual' && fed.length === 1 && fed[0].payload.bales === 9 && fed[0].payload.herd_lot_id === uLot && led && again === 'Feed again' && / · /.test(who) && still === 0,
          !mine(r) ? notMine(r) : `sheet ${open ? 'open' : 'NOT open'} · box ${labelled ? `"Total fed today" = "${filled}"` : 'not labelled Total fed today'} · ${state} · receipt offers "${offered}" · ${fed.length} feeding(s) of ${String(fed[0]?.payload.bales)} · row "${who}" / "${again}" · usual rows left ${still}`)
      }

      // 5 — the hay page: three lines in the open, the one-line equation, the run-out at the usual; 320 and 390.
      {
        const eq = `700 counted ${monthDay(counted)} − 133 by the usual − 9 recorded = about 558`
        const seen: string[] = []
        let r = ''
        for (const w of [390, 320]) {
          await up.setViewportSize({ width: w, height: 844 })
          r = await hay()
          const number = await txt(up, '[data-audit="hay-on-hand-number"]')
          const three = (await up.locator('[data-audit="hay-three"] li').allInnerTexts().catch(() => [] as string[])).map(l => l.replace(/\s+/g, ' ').trim())
          await up.locator('[data-audit="hay-details"] summary, [data-audit="hay-details"] button').first().click({ timeout: 8_000 }).catch(() => {})
          const line = await txt(up, '[data-audit="hay-equation-line"]'), runOut = await txt(up, '[data-audit="hay-run-out"]')
          const usual = await txt(up, '[data-audit="usual-line"]')
          const over = await up.evaluate(SIDE).catch(() => 999) as number
          if (!/^about 558$/.test(number)) seen.push(`${w}: the number reads "${number}"`)
          if (!(three.length === 3 && /^700 counted /.test(three[0]) && three[1] === '9 recorded since' && three[2] === '133 by the usual since')) seen.push(`${w}: the three lines read "${three.join(' | ')}"`)
          if (line !== eq) seen.push(`${w}: the equation reads "${line}"`)
          if (runOut !== runsOut(558, 7)) seen.push(`${w}: run-out reads "${runOut}" — 558 ÷ 7 = 79 whole days from the ranch's ${denver(Date.now())} wants "${runsOut(558, 7)}"`)
          if (!usual.startsWith(`7 bales · ${BUNCH}`) || !/The usual/.test(usual) || !/Change$/.test(usual)) seen.push(`${w}: the usual's own line reads "${usual}"`)
          if (over > 1) seen.push(`${w}: ${over} px of sideways scroll`)
        }
        await up.setViewportSize({ width: 390, height: 844 })
        await up.goto('/ranch', { waitUntil: 'domcontentloaded' })
        const ranchNumber = await up.locator('main').first().innerText({ timeout: 25_000 }).catch(() => '')
        if (!/about 558/.test(ranchNumber.replace(/\s+/g, ' '))) seen.push('the Ranch view does not say "about 558"')
        record(`66 (rulings 2, 2c): the hay page says "about 558", its three lines, and "${eq}" at 390 and 320; the run-out is 79 whole days from the ranch's own day, at the usual; the Ranch view says about too`,
          mine(r) && seen.length === 0, !mine(r) ? notMine(r) : seen.length ? seen.join(' · ') : 'both widths, every line as written')
      }

      // 6 — the bunch's head changes: the number does not move, Today asks once, Still right ends it.
      {
        const at = new Date().toISOString()
        const h1 = await admin.from('events').insert({ id: randomUUID(), user_id: uid, ranch_id: uRanch, type: 'head_count_set', ts: at, schema_version: 1, payload: { lot_id: uLot, reason: 'edit', source: 'manual', head_before: 300, head_after: 220 } })
        const h2 = await admin.from('herd_lots').update({ head_count: 220 }).eq('id', uLot)
        const { data: lotNow } = await admin.from('herd_lots').select('head_count').eq('id', uLot).maybeSingle()
        const head = (lotNow as { head_count?: number } | null)?.head_count
        const r = await today()
        const ask = await txt(up, '[data-audit="usual-ask-line"]'), kind = await up.locator('[data-audit="usual-ask"]').first().getAttribute('data-kind').catch(() => null)
        const place = await txt(up, '[data-audit="place-on-hand"]')
        await up.locator('[data-audit="usual-still-right"]').first().click({ timeout: 10_000 }).catch(() => {})
        const gone = (await up.locator('[data-audit="usual-ask"]').count()) === 0
        await up.waitForTimeout(2_500)   // the second "Still right" of this run shares its label with the first; give it its own time to leave
        const oks = await standing('usual_ok')
        const newest = oks.find(o => ((o.payload.heads ?? {}) as Record<string, number>)[uLot] === 220)
        await today()
        const askAfter = await up.locator('[data-audit="usual-ask"]').count(), placeAfter = await txt(up, '[data-audit="place-on-hand"]')
        const name = '66 (ruling 1): the bunch goes from 300 to 220 head — the hay number does not move, Today asks once in the order\'s words, and Still right is the end of it'
        if (head !== 220) record(name, false, `the fixture could not set the head to 220 (reads ${String(head)}; ${h1.error?.message ?? ''} ${h2.error?.message ?? ''}) — nothing read`)
        else record(name,
          mine(r) && ask === `${BUNCH} went from 300 to 220 head. Still 7 bales?` && kind === 'head' && /^about 558 bales on hand/.test(place) && gone && !!newest && askAfter === 0 && /^about 558 bales on hand/.test(placeAfter),
          !mine(r) ? notMine(r) : `"${ask}" (${kind}) · place "${place}" → "${placeAfter}" · the line ${gone ? 'left on the tap' : 'STAYED'} · kept with the new head: ${newest ? 'yes' : 'NO'} · asked again after: ${askAfter}`)
      }

      // 7 — the one form: a usual's own line opens it, "Starting when?" is today, and saving sets the new amount from today.
      {
        const r = await hay()
        await up.locator('[data-audit="usual-line"] button').first().click({ timeout: 10_000 }).catch(() => {})
        const sheet = up.locator('[data-audit="usual-sheet"]')
        const open = await sheet.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true).catch(() => false)
        const title = await txt(up, '[data-audit="usual-sheet-title"]')
        // The earliest day comes from the ranch (its last hay count); the form is usable before it answers, so wait for it before reading it.
        await up.waitForFunction(`(function(){ var e = document.querySelector('[data-audit="usual-from"]'); return !!e && !!e.getAttribute('min') })()`, undefined, { timeout: 20_000 }).catch(() => {})
        const asks = (await sheet.innerText().catch(() => '')).replace(/\s+/g, ' ')
        const from = await sheet.locator('[data-audit="usual-from"]').inputValue().catch(() => '')
        const min = await sheet.locator('[data-audit="usual-from"]').getAttribute('min').catch(() => null)
        const had = await sheet.locator('[data-audit="usual-bales-input"]').inputValue().catch(() => '')
        await sheet.locator('[data-audit="usual-bales-plus"]').click({ timeout: 5_000 }).catch(() => {})
        const save = await txt(up, '[data-audit="usual-save"]')
        const stop = await sheet.locator('[data-audit="usual-stop"]').count()
        await sheet.locator('[data-audit="usual-save"]').click({ timeout: 5_000 }).catch(() => {})
        const state = await sent(/^The usual: 8 bales/)
        const rows = await standing('usual_feeding')
        const set = rows.find(x => x.payload.bales === 8)
        await hay()
        const line = await txt(up, '[data-audit="usual-line"]'), number = await txt(up, '[data-audit="hay-on-hand-number"]')
        record('66 (ruling 1): the usual\'s line opens the one form — bales, how often, "Starting when?" filled with today and reaching back to the last hay count — and "Make 8 bales the usual" sets it from today without moving a day already past',
          mine(r) && open && title === `Usual feeding · ${BUNCH}` && /Starting when\?/.test(asks) && /Every day/.test(asks) && /Every other day/.test(asks) && /Every third day/.test(asks) && from === denver(Date.now()) && min === counted && had === '7' && save === 'Make 8 bales the usual' && stop === 1 && state === 'Sent' && !!set && set.payload.from === from && set.payload.head_at === 220 && line.startsWith(`8 bales · ${BUNCH}`) && /^about 558$/.test(number),
          !mine(r) ? notMine(r) : `sheet ${open ? `"${title}"` : 'NOT open'} · starting "${from}" (earliest ${min}) · had ${had} · save reads "${save}" · ${state} · kept ${set ? `8 from ${String(set.payload.from)}` : 'NOTHING'} · line "${line}" · number "${number}"`)
      }
      await uc.close()
    }

    // ── Block 63 — every map and radar source is one we are allowed to charge on ──
    // Read off the requests the browser actually MADE, never the source. Identity
    // first: a map must have PAINTED a tile from Esri's keyed host before its
    // silence about the other hosts means anything. Hosts only are printed — a
    // tile's address carries the key.
    {
      const BANNED = /tile\.openstreetmap\.org|rainviewer\.com|icons\.duckduckgo\.com/
      const STREET = 'static-map-tiles-api.arcgis.com', SATELLITE = 'ibasemaps-api.arcgis.com'
      const ring = [[-108.32, 47.11], [-108.30, 47.11], [-108.30, 47.10], [-108.32, 47.10], [-108.32, 47.11]]
      const { error: seedErr } = await admin.from('places').insert({ user_id: userId, ranch_id: ranchId, name: `${PREFIX} 63 pasture`, kind: 'pasture', geometry: { type: 'Polygon', coordinates: [ring] }, acres: 420 })
      // Block 74 hands the account back with no home county, and Weather has no county map
      // for an account with none. This walk is Petroleum County's map, and says so first.
      await admin.from('profiles').update({ home_county_fips: '30069' }).eq('id', userId)
      const hostOf = (u: string) => { try { return new URL(u).host } catch { return '' } }
      const walk = async (path: string, mapSel: string, want: string[], between?: (pg: Page) => Promise<void>) => {
        const pg = await ctx.newPage()
        const asked: string[] = []
        pg.on('request', r => asked.push(r.url()))
        const tiles = `${mapSel} img.leaflet-tile-loaded`
        const paintedHosts = async () => (await pg.evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(tiles)})).map(function (i) { return i.src })`).catch(() => []) as string[]).map(hostOf)
        await pg.goto(path, { waitUntil: 'domcontentloaded' }).catch(() => {})
        const map = pg.locator(`${mapSel} .leaflet-container`).first()
        const up = await map.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true).catch(() => false)
        if (up) await map.scrollIntoViewIfNeeded().catch(() => {})
        await pg.locator(tiles).first().waitFor({ state: 'attached', timeout: 25_000 }).catch(() => {})
        const painted = new Set(await paintedHosts())
        if (up && between) { await between(pg); await pg.waitForTimeout(4_000); for (const h of await paintedHosts()) painted.add(h) }
        await pg.waitForTimeout(1_500)
        const banned = [...new Set(asked.filter(u => BANNED.test(u)).map(hostOf))]
        const missing = want.filter(h => !painted.has(h))
        const title = ((await pg.locator('main h1').first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim()
        await pg.close()
        return { up, title, painted: [...painted].filter(Boolean), missing, banned, asked: asked.length }
      }
      const say = (w: Awaited<ReturnType<typeof walk>>) => `"${w.title.slice(0, 50)}" · map ${w.up ? 'up' : 'NOT PAINTED'} · tiles painted from ${w.painted.join(', ') || 'NOWHERE'}${w.missing.length ? ` · none from ${w.missing.join(', ')}` : ''} · ${w.asked} requests · ${w.banned.length ? `ASKED ${w.banned.join(', ')}` : 'none to OpenStreetMap, RainViewer or DuckDuckGo'}`
      const county = await walk('/weather', '[data-audit="weather-drought-map"]', [STREET])
      record('63 (ruling 2): the county map on Weather paints Esri\'s keyed street map and asks nothing of tile.openstreetmap.org, rainviewer.com or icons.duckduckgo.com',
        /Petroleum County/.test(county.title) && county.up && county.missing.length === 0 && county.banned.length === 0, say(county))
      await admin.from('profiles').update({ home_county_fips: null }).eq('id', userId)
      const ranch = await walk('/ranch?tab=ground', '[data-audit="ranch-map"]', [SATELLITE, STREET], async pg => { await pg.locator('[data-audit="ranch-map"] [data-audit="map-layers"]').first().click({ timeout: 8_000 }).catch(() => {}) })
      record('63 (ruling 2): the ranch map paints Esri\'s keyed satellite picture, then Esri\'s keyed street map on Layers, and asks nothing of tile.openstreetmap.org, rainviewer.com or icons.duckduckgo.com',
        !seedErr && ranch.up && ranch.missing.length === 0 && ranch.banned.length === 0, seedErr ? `the drawn pasture was not seeded: ${seedErr.message}` : say(ranch))
    }

    // ── Block 67 — the first minute ──
    await firstMinuteChecks({ browser, BASE, BYPASS, admin, record, PREFIX, FOUR, ownerCtx: ctx })

    // 28 — "You asked for this. It's in." (Block 56C)
    await shippedChecks({ browser, BASE, BYPASS, admin, record, PREFIX })

    // 29 — a copy of your records (Block 71)
    await copyChecks({ browser, BASE, BYPASS, admin, record, PREFIX })

    // 30 — the count trail and the calf tally (Block 68)
    await countTrailChecks({ browser, BASE, BYPASS, admin, record, PREFIX })

    // 31 — calving: pair out, and what is left (Block 72)
    await pairOutChecks({ browser, BASE, BYPASS, admin, record, PREFIX })

    // 32 — nothing covers anything, and the map in colour (Block 75)
    await layerSweepChecks({ browser, BASE, BYPASS, admin, record, gap, PREFIX })

    // 33 — the outbox timer: a wake never pushes a send back
    await outboxTimerChecks({ browser, BASE, BYPASS, admin, record, PREFIX })
  } catch (e) {
    if (e instanceof OnlyDone) console.log(`\nONLY=${process.env.ONLY} — sign-in and that one section; every other section was NOT run. A partial, not the fast tier.`)
    else record('the fast tier ran to the end', false, e instanceof Error ? e.message.slice(0, 120) : String(e))
  } finally {
    await browser.close().catch(() => {})
    await sweep('after the run')
  }

  const fails = results.filter(r => !r.ok).length
  if (namedGaps.length) console.log(`\nGAPS — named, not run on this BASE:\n${namedGaps.map(g => `  · ${g.name.slice(0, 110)}`).join('\n')}`)
  console.log(`\n${results.length - fails} PASS · ${fails} FAIL · ${namedGaps.length} GAP${fails ? '  — BLOCKED' : ''}${leftBehind.length ? `  ·  ${leftBehind.length} NOT CLEANED UP (named above)` : ''}  ·  ${Math.round((Date.now() - t0) / 1000)}s  —  ${suiteIdentity()}\n`)
  process.exit(fails ? 1 : 0)
}

main().catch(e => { console.error('fast tier crashed:', e instanceof Error ? e.message : e); process.exit(2) })
