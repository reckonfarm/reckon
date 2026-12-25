// ─── A copy of your records — the checks (Block 71) ───────────────────────────
// Two halves, one reader.
//
//   openCopy / copyFaults   what a zip must be, read mechanically: README.txt
//                           first; exactly the files README names; every column
//                           header of every .csv explained in README under that
//                           file. Used by the isolation suite and the fast tier.
//
//   copyChecks              fast tier section 29 (ONLY=71), on its own
//                           SMOKE-FAST ranch with an owner and a hand:
//     a. at 320 the row reads "Get a copy of your records" with its one line
//        under it, as PAINTED, no sideways scroll, a 48 px button;
//     b. a tap downloads the zip; it opens; README and the files agree; every
//        header is explained; record.csv has exactly as many rows as the ranch
//        has entries, counted from the database; the time and size are printed;
//     c. a corrected record and a deleted record are both there, marked the way
//        README says; two rain readings on one day are two rows, never a sum;
//        words that start like a formula are kept as words; no "@" anywhere,
//        though the hand has no name set and the app would fall back to email;
//     d. the row then reads "Copy made <time>."; a second tap inside the minute
//        reads the wait line; with no signal it reads the needs-signal line and
//        nothing goes in the outbox;
//     e. the hand's row has no button and says who can.
//
// The order's words are written out here and never imported from the app.
// This section makes its rows directly and sends no mail.

import type { Browser, Page } from 'playwright'
import type { SupabaseClient } from '@supabase/supabase-js'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { unzipSync, strFromU8 } from 'fflate'
import { madeRanch } from './ranch-sweep'

export const COPY_EMAIL = 'smoke-fast-copy@dryline.farm'
export const COPY_HAND_EMAIL = 'smoke-fast-copy-hand@dryline.farm'

const TITLE = 'Get a copy of your records'
const UNDER = 'Everything your ranch has put in, in plain files. Made fresh each time.'
const OWNER_ONLY = 'Only the ranch owner can get a copy.'
const JUST_MADE = 'Your copy was just made. Try again in a minute.'
const NO_SIGNAL = 'Needs signal. Try again when you have it.'
const MADE = /^Copy made \d{1,2}:\d{2}\s?(AM|PM)\.$/

export interface OpenedCopy { order: string[]; files: Map<string, string>; bytes: number }

/** Opens a zip, or says why it would not open. Never a pass on something that is not a zip. */
export function openCopy(bytes: Uint8Array): OpenedCopy | { error: string } {
  if (bytes.length < 4 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) return { error: `not a zip (${bytes.length} bytes, starts "${strFromU8(bytes.slice(0, 40)).replace(/\s+/g, ' ')}")` }
  try {
    const un = unzipSync(bytes)
    const order = Object.keys(un)
    // Decoded with the mark KEPT: the usual decoder drops it, and the mark is one of the things being checked.
    const keep = new TextDecoder('utf-8', { ignoreBOM: true })
    return { order, files: new Map(order.map(n => [n, keep.decode(un[n])])), bytes: bytes.length }
  } catch (e) { return { error: `the zip would not open: ${e instanceof Error ? e.message : String(e)}` } }
}

/** A .csv as its header and its rows. Quoted cells, doubled quotes, CRLF, and the mark Excel needs. */
export function parseCsv(text: string): { bom: boolean; header: string[]; rows: Record<string, string>[] } {
  const bom = text.charCodeAt(0) === 0xfeff
  const s = bom ? text.slice(1) : text
  const out: string[][] = []
  let row: string[] = [], cur = '', quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++
      row.push(cur); cur = ''; out.push(row); row = []
    } else cur += c
  }
  if (cur !== '' || row.length) { row.push(cur); out.push(row) }
  const header = out[0] ?? []
  return { bom, header, rows: out.slice(1).map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))) }
}

/** The files README names: a line that starts with the file's name and a colon. */
export function readmeNames(readme: string): string[] {
  return [...readme.matchAll(/^([A-Za-z0-9][A-Za-z0-9._-]*\.(?:txt|csv|geojson)):/gm)].map(m => m[1])
}

/** Everything mechanically wrong with a copy's shape. Empty = README and the files agree. */
export function copyFaults(copy: OpenedCopy): string[] {
  const faults: string[] = []
  const readme = copy.files.get('README.txt')
  if (!readme) return ['no README.txt in the zip']
  if (copy.order[0] !== 'README.txt') faults.push(`README.txt is not first (first is ${copy.order[0]})`)
  const named = readmeNames(readme)
  for (const n of named) if (!copy.files.has(n)) faults.push(`README names ${n}, which is not in the zip`)
  for (const n of copy.order) if (!named.includes(n)) faults.push(`${n} is in the zip and README does not name it`)
  for (const n of copy.order.filter(f => f.endsWith('.csv'))) {
    const { bom, header } = parseCsv(copy.files.get(n)!)
    if (!bom) faults.push(`${n} has no mark for Excel`)
    if (header.length === 0) faults.push(`${n} has no header`)
    // The file's own part of README: from its line to the next blank line.
    const at = readme.search(new RegExp(`^${n.replace(/[.]/g, '\\.')}:`, 'm'))
    const block = at < 0 ? '' : readme.slice(at).split(/\r?\n\r?\n/)[0]
    for (const h of header) if (!new RegExp(`^  ${h}\\s+\\S`, 'm').test(block)) faults.push(`${n}: column "${h}" is not explained in README`)
  }
  return faults
}

/** Which files hold a piece of text. */
export const filesHolding = (copy: OpenedCopy, needle: string): string[] => copy.order.filter(n => copy.files.get(n)!.includes(needle))

interface Deps {
  browser: Browser
  BASE: string
  BYPASS: string | undefined
  admin: SupabaseClient
  record: (name: string, ok: boolean, detail?: string) => void
  PREFIX: string
}

export async function copyChecks(d: Deps): Promise<void> {
  const { browser, BASE, BYPASS, admin, record, PREFIX } = d
  const HDR: Record<string, string> = BYPASS ? { 'x-vercel-protection-bypass': BYPASS, 'x-vercel-set-bypass-cookie': 'true' } : {}
  const RANCH = `${PREFIX} copy ranch`
  const FORMULA = `+2 ${PREFIX} calves by the creek`
  const GONE = `${PREFIX} a note that was deleted`
  // Not a phone's pointer on purpose: the row hands a phone's share sheet the file, and a check can only catch a download.
  const newCtx = () => browser.newContext({ baseURL: BASE, viewport: { width: 320, height: 720 }, locale: 'en-US', timezoneId: 'America/Denver', serviceWorkers: 'block', acceptDownloads: true, extraHTTPHeaders: HDR })
  const ctx = await newCtx()
  const pg = await ctx.newPage()
  const handCtx = await newCtx()
  try {
    // ── the fixture: an owner with a name, a hand with none, and a small record with one of everything the copy must mark ──
    const mk = async (email: string) => (await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { smoke: true } })).data?.user?.id ?? ''
    const uid = await mk(COPY_EMAIL), hand = await mk(COPY_HAND_EMAIL)
    const errs: string[] = []
    const step = async (what: string, p: PromiseLike<{ error: { message: string } | null }>) => { const { error } = await p; if (error) errs.push(`${what}: ${error.message}`) }
    let ranch = '', fedOld = '', fedNew = '', gone = ''
    if (uid && hand) {
      await step('owner profile', admin.from('profiles').upsert({ id: uid, email: COPY_EMAIL, display_name: `${PREFIX} Owner`, home_county_fips: '30069' }))
      await step('hand profile', admin.from('profiles').upsert({ id: hand, email: COPY_HAND_EMAIL, display_name: null, home_county_fips: '30069' }))
      const { data: r, error } = await admin.from('ranches').insert({ name: RANCH }).select('id').single()
      if (error) errs.push(`ranch: ${error.message}`)
      ranch = (r as { id: string } | null)?.id ?? ''
      madeRanch(ranch)
    } else errs.push('the two people could not be made')
    if (ranch) {
      await step('owner', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: uid, role: 'owner' }))
      await step('hand', admin.from('ranch_members').insert({ ranch_id: ranch, user_id: hand, role: 'member' }))
      const { data: place, error: pErr } = await admin.from('places').insert({ user_id: uid, ranch_id: ranch, name: `${PREFIX} gauge pasture`, kind: 'pasture' }).select('id').single()
      if (pErr) errs.push(`place: ${pErr.message}`)
      const placeId = (place as { id: string } | null)?.id ?? null
      const lot = randomUUID(), now = Date.now()
      const at = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString()
      const ev = (type: string, by: string, hoursAgo: number, payload: Record<string, unknown>, more: Record<string, unknown> = {}) => ({ id: randomUUID(), user_id: by, ranch_id: ranch, device_id: null, type, ts: at(hoursAgo), schema_version: 1, payload: { source: 'manual', schema_version: 1, ...payload }, ...more })
      await step('bunch', admin.from('herd_lots').insert({ id: lot, ranch_id: ranch, class: 'cows', name: `${PREFIX} copy cows`, head_count: 60, avg_weight: 1200, weight_unit: 'lb', created_by: uid, updated_by: uid }))
      await step('head', admin.from('events').insert(ev('head_count_set', uid, 50, { lot_id: lot, reason: 'created', head_after: 60, head_before: null })))
      // Two readings on one day: two rows, and no row that is their sum.
      await step('rain 1', admin.from('events').insert(ev('rain', uid, 30, { place_id: placeId, inches: 0.3 })))
      await step('rain 2', admin.from('events').insert(ev('rain', hand, 29, { place_id: placeId, inches: 0.2 })))
      // A feeding, then its correction: the database stamps the first as replaced (054).
      const old = ev('hay_fed', hand, 26, { place_id: placeId, bales: 6, herd_lot_id: lot })
      const fixed = ev('hay_fed', uid, 26, { place_id: placeId, bales: 5, herd_lot_id: lot }, { supersedes_event_id: old.id, correction_reason: `${PREFIX} five, not six` })
      fedOld = old.id; fedNew = fixed.id
      await step('feeding', admin.from('events').insert(old))
      await step('correction', admin.from('events').insert(fixed))
      // A note in the trash, and a note whose words start the way a formula does.
      const trashed = ev('note', hand, 20, { place_id: null, note: GONE, herd_lot_id: null }, { deleted_at: at(19), deleted_by: uid })
      gone = trashed.id
      await step('deleted note', admin.from('events').insert(trashed))
      await step('formula note', admin.from('events').insert(ev('note', uid, 10, { place_id: placeId, note: FORMULA, herd_lot_id: lot })))
      await step('water', admin.from('events').insert(ev('water_check', uid, 5, { place_id: placeId, state: 'low' })))
      // Block 68: a calf tally — its own kind, with its own four columns.
      await step('calf tally', admin.from('events').insert(ev('calves_counted', hand, 4, { place_id: placeId, herd_lot_id: lot, working: 'branding', cows: 58, heifer_calves: 27, steer_calves: 29, expected: 60 })))
    }
    const seedErr = errs.join(' · ')

    const signIn = async (page: Page, email: string) => {
      const link = await admin.auth.admin.generateLink({ type: 'magiclink', email })
      await page.goto(`/auth/callback?token_hash=${link.data?.properties?.hashed_token}&type=magiclink&next=/account`, { waitUntil: 'domcontentloaded' }).catch(() => {})
      await page.waitForURL(u => !u.pathname.startsWith('/auth/callback'), { timeout: 20_000 }).catch(() => {})
      await page.goto('/account', { waitUntil: 'domcontentloaded' }).catch(() => {})
      await page.locator('[data-audit="copy-row"]').first().waitFor({ state: 'visible', timeout: 30_000 }).catch(() => {})
      return ((await page.locator('[data-audit="account-email"]').first().innerText().catch(() => '')) ?? '').trim()
    }
    const painted = async (page: Page, sel: string) => (await page.locator(sel).first().isVisible().catch(() => false)) ? ((await page.locator(sel).first().innerText().catch(() => '')) ?? '').replace(/\s+/g, ' ').trim() : ''

    // ── a — the row at 320, as painted ──
    const whose = await signIn(pg, COPY_EMAIL)
    const mine = whose === COPY_EMAIL && !seedErr && !!ranch
    const notMine = `could not confirm the account or its fixture (the page says "${whose}"${seedErr ? `; fixture: ${seedErr.slice(0, 160)}` : ''}) — nothing read`
    {
      const look = mine ? await pg.evaluate(`(function(){
        var row = document.querySelector('[data-audit="copy-row"]'); if (!row) return null;
        var b = row.querySelector('[data-audit="copy-button"]'), u = row.querySelector('[data-audit="copy-under"]');
        var shout = [b, u].filter(Boolean).filter(function(e){ return getComputedStyle(e).textTransform !== 'none' }).length;
        var box = b ? b.getBoundingClientRect() : null;
        return { owner: row.getAttribute('data-owner'), h: box ? Math.round(box.height) : 0, right: Math.round(row.getBoundingClientRect().right), width: window.innerWidth, over: document.documentElement.scrollWidth - window.innerWidth, shout: shout, clipped: [b, u].filter(Boolean).filter(function(e){ return e.scrollWidth > e.clientWidth + 1 }).length };
      })()`) as { owner: string; h: number; right: number; width: number; over: number; shout: number; clipped: number } | null : null
      const title = mine ? await painted(pg, '[data-audit="copy-button"]') : '', under = mine ? await painted(pg, '[data-audit="copy-under"]') : ''
      record('71 (a): at 320 the owner\'s row reads "Get a copy of your records" with its one line under it, as painted — a 48 px button, nothing cut off, no sideways scroll',
        mine && !!look && look.owner === 'yes' && title === TITLE && under === UNDER && look.h >= 48 && look.over <= 0 && look.right <= look.width && look.shout === 0 && look.clipped === 0,
        mine ? (look ? `"${title}" · "${under}" · button ${look.h}px · right ${look.right}/${look.width} · sideways ${look.over} · shouted ${look.shout} · cut off ${look.clipped}` : 'the row is not on /account') : notMine)
    }

    // ── b + c — tap, catch the file, and read it ──
    let copy: OpenedCopy | null = null, openErr = '', madeMs = '', statusAfter = ''
    if (mine) {
      const answered = pg.waitForResponse(r => new URL(r.url()).pathname === '/api/ranch/copy', { timeout: 60_000 }).catch(() => null)
      const dl = pg.waitForEvent('download', { timeout: 60_000 }).catch(() => null)
      const t0 = Date.now()
      await pg.locator('[data-audit="copy-button"]').click({ timeout: 10_000 }).catch(() => {})
      const res = await answered
      const download = res && res.status() === 200 ? await dl : null
      const wall = Date.now() - t0
      if (!res) openErr = 'the route did not answer'
      else if (res.status() !== 200) openErr = `the route answered ${res.status()}${res.status() === 404 ? ' — it is NOT deployed on this BASE' : ''}`
      else if (!download) openErr = 'the route answered 200 and the browser was handed no file'
      else {
        const path = await download.path().catch(() => null)
        const opened = path ? openCopy(new Uint8Array(readFileSync(path))) : { error: 'the downloaded file could not be read' }
        if ('error' in opened) openErr = opened.error
        else { copy = opened; madeMs = `${res.headers()['x-copy-made-ms'] ?? '?'} ms on the server, ${wall} ms tap to file, ${opened.bytes.toLocaleString('en-US')} bytes, named ${download.suggestedFilename()}` }
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Denver' })
        record('71 (b): a tap downloads one file named dryline-<ranch>-<day>.zip, made in under ten seconds',
          !!copy && download.suggestedFilename() === `dryline-smoke-fast-copy-ranch-${today}.zip` && wall < 10_000, copy ? madeMs : openErr)
      }
      await pg.locator('[data-audit="copy-status"]').first().waitFor({ state: 'visible', timeout: 15_000 }).catch(() => {})
      statusAfter = await painted(pg, '[data-audit="copy-status"]')
    }
    const cant = !mine ? notMine : `the copy was not read: ${openErr}`
    if (!copy) record('71 (b): a tap downloads one file named dryline-<ranch>-<day>.zip, made in under ten seconds', false, cant)

    {
      const faults = copy ? copyFaults(copy) : []
      record('71 (b): the zip opens and holds README.txt first, every file README names and no file it does not; every column header of every .csv is explained in README under its file',
        !!copy && faults.length === 0, copy ? (faults.length ? faults.slice(0, 6).join(' · ') : `${copy.order.join(', ')}`) : cant)
    }
    const csv = (name: string) => parseCsv(copy?.files.get(name) ?? '')
    {
      const { count, error } = await admin.from('events').select('id', { count: 'exact', head: true }).eq('ranch_id', ranch || randomUUID()).is('device_id', null).neq('type', 'alert')
      const rows = copy ? csv('record.csv').rows.length : -1
      record('71 (b): record.csv has exactly as many rows as the ranch has entries, counted from the database',
        !!copy && !error && count != null && count > 0 && rows === count, copy ? `record.csv ${rows} · database ${error ? error.message : count}` : cant)
    }
    {
      const rec = copy ? csv('record.csv').rows : []
      const byId = (id: string) => rec.find(r => r.record_id === id)
      const o = byId(fedOld), n = byId(fedNew), g = byId(gone)
      const readme = copy?.files.get('README.txt') ?? ''
      const said = /corrected record[^\n]*counts[^\n]*corrected_by_id[^\n]*corrects_id/i.test(readme) && /deleted record[^\n]*counts[^\n]*deleted_day[^\n]*deleted_by/i.test(readme)
      const corrected = !!o && !!n && o.counts === 'no' && o.corrected_by_id === fedNew && o.number === '6' && n.counts === 'yes' && n.corrects_id === fedOld && n.number === '5' && n.correction_reason === `${PREFIX} five, not six`
      const deleted = !!g && g.counts === 'no' && /^\d{4}-\d{2}-\d{2}$/.test(g.deleted_day) && g.deleted_by === `${PREFIX} Owner` && g.note === GONE
      record('71 (c): a corrected record and a deleted record are both in the copy, marked the way README says — the old feeding does not count and points at the one that replaced it; the deleted note says when and who',
        !!copy && said && corrected && deleted,
        copy ? `README says how ${said} · old ${o ? `counts ${o.counts}, corrected_by ${o.corrected_by_id === fedNew ? 'the new one' : o.corrected_by_id || 'empty'}` : 'MISSING'} · new ${n ? `counts ${n.counts}, corrects ${n.corrects_id === fedOld ? 'the old one' : n.corrects_id || 'empty'}` : 'MISSING'} · deleted ${g ? `counts ${g.counts}, ${g.deleted_day || 'no day'}, by "${g.deleted_by}"` : 'MISSING'}` : cant)
    }
    {
      // Block 68: the calf tally is a row in both sheets, kind "Calves counted", with its own four columns (README explains each — the check above).
      const want = { kind: 'Calves counted', working: 'Branding', cows_counted: '58', heifer_calves: '27', steer_calves: '29' }
      const rowIn = (name: string) => (copy ? csv(name).rows : []).filter(r => r.kind === want.kind)
      const m = rowIn('cattle-moves.csv'), r = rowIn('record.csv')
      const fits = (row: Record<string, string> | undefined) => !!row && row.working === want.working && row.cows_counted === want.cows_counted && row.heifer_calves === want.heifer_calves && row.steer_calves === want.steer_calves && row.counts === 'yes'
      const others = copy ? csv('cattle-moves.csv').rows.filter(x => x.kind !== want.kind && (x.working || x.cows_counted || x.heifer_calves || x.steer_calves)).length : -1
      record('68 (copy): a calf tally is one row in record.csv and one in cattle-moves.csv, kind "Calves counted", with working, cows_counted, heifer_calves and steer_calves filled — and those four empty on every other row',
        !!copy && m.length === 1 && r.length === 1 && fits(m[0]) && fits(r[0]) && m[0].expected === '60' && r[0].number === '56' && r[0].unit === 'calves' && others === 0,
        copy ? `cattle-moves ${m.length} row${m[0] ? ` (${m[0].working}, cows ${m[0].cows_counted}, heifers ${m[0].heifer_calves}, steers ${m[0].steer_calves}, bunch held ${m[0].expected})` : ''} · record ${r.length} row${r[0] ? ` (number ${r[0].number} ${r[0].unit}; "${(r[0].words ?? '').slice(0, 80)}")` : ''} · other rows with a tally column filled ${others}` : cant)
    }
    {
      const rain = copy ? csv('rain.csv').rows : []
      const inches = rain.map(r => r.inches).sort()
      record('71 (c): two rain readings on one day are two rows, each by itself, never a sum', !!copy && rain.length === 2 && inches.join(',') === '0.2,0.3' && rain.every(r => r.counts === 'yes'), copy ? `rain.csv rows ${rain.length} · inches ${inches.join(', ') || 'none'}` : cant)
    }
    {
      const notes = copy ? csv('notes.csv').rows : []
      const raw = copy?.files.get('notes.csv') ?? ''
      const kept = notes.some(r => r.note === ` ${FORMULA}`)
      const people = copy ? csv('people.csv').rows : []
      const at = copy ? filesHolding(copy, '@') : []
      const hand2 = people.find(r => r.role === 'Member')
      record('71 (c): no "@" anywhere in the zip — the hand has no name set and is written "Person 2", never an email; words that start like a formula are kept as words with one space in front',
        !!copy && at.length === 0 && !!hand2 && hand2.person === 'Person 2' && people.length === 2 && kept && raw.includes(`" ${FORMULA}"`),
        copy ? `"@" in ${at.length ? at.join(', ') : 'no file'} · people ${people.map(p => `${p.person} (${p.role})`).join(', ')} · formula note kept ${kept}` : cant)
    }

    // ── d — what the row says after, on the second tap, and with no signal ──
    {
      record('71 (d): after the file the row reads "Copy made <time>."', mine && MADE.test(statusAfter), mine ? `"${statusAfter}"` : notMine)
      let second = '', status2 = 0
      if (mine) {
        const answered = pg.waitForResponse(r => new URL(r.url()).pathname === '/api/ranch/copy', { timeout: 30_000 }).catch(() => null)
        await pg.locator('[data-audit="copy-button"]').click({ timeout: 10_000 }).catch(() => {})
        status2 = (await answered)?.status() ?? 0
        await pg.waitForFunction(`(function(){ var e = document.querySelector('[data-audit="copy-status"]'); return !!e && !/^Copy made/.test(e.innerText) })()`, undefined, { timeout: 10_000 }).catch(() => {})
        second = await painted(pg, '[data-audit="copy-status"]')
      }
      record('71 (d): a second tap inside the minute reads "Your copy was just made. Try again in a minute."', mine && second === JUST_MADE && status2 === 429, mine ? `"${second}" · route ${status2}` : notMine)
      let off = '', outbox: string | null = null
      if (mine) {
        await ctx.setOffline(true)
        await pg.locator('[data-audit="copy-button"]').click({ timeout: 10_000 }).catch(() => {})
        await pg.waitForFunction(`(function(){ var e = document.querySelector('[data-audit="copy-status"]'); return !!e && /signal/.test(e.innerText) })()`, undefined, { timeout: 10_000 }).catch(() => {})
        off = await painted(pg, '[data-audit="copy-status"]')
        outbox = await pg.evaluate(`localStorage.getItem('dryline_outbox_v1')`).catch(() => 'unreadable') as string | null
        await ctx.setOffline(false)
      }
      record('71 (d): with no signal the row reads "Needs signal. Try again when you have it." and nothing is queued', mine && off === NO_SIGNAL && (outbox === null || outbox === '[]'), mine ? `"${off}" · outbox ${outbox ?? 'empty'}` : notMine)
    }

    // ── e — the hand ──
    {
      const hp = await handCtx.newPage()
      const who = await signIn(hp, COPY_HAND_EMAIL)
      const ok = who === COPY_HAND_EMAIL && !seedErr
      const title = ok ? await painted(hp, '[data-audit="copy-row"] [data-audit="copy-title"]') : '', line = ok ? await painted(hp, '[data-audit="copy-row"] [data-audit="copy-status"]') : ''
      const buttons = ok ? await hp.locator('[data-audit="copy-row"] button, [data-audit="copy-row"] a').count() : -1
      const over = ok ? await hp.evaluate('document.documentElement.scrollWidth - window.innerWidth') as number : 0
      const api = ok ? await hp.request.get('/api/ranch/copy').then(async r => ({ status: r.status(), type: r.headers()['content-type'] ?? '', body: (await r.text()).slice(0, 80) })).catch(() => ({ status: 0, type: '', body: '' })) : { status: 0, type: '', body: '' }
      record('71 (e): a hand sees the row with no button and "Only the ranch owner can get a copy." at 320, and the route refuses the hand with the same words',
        ok && title === TITLE && line === OWNER_ONLY && buttons === 0 && over <= 0 && api.status === 403 && api.body.includes(OWNER_ONLY) && !/zip/.test(api.type),
        ok ? `"${title}" · "${line}" · controls ${buttons} · sideways ${over} · route ${api.status} ${api.body}` : `could not confirm the hand's account (the page says "${who}"${seedErr ? `; fixture: ${seedErr.slice(0, 120)}` : ''}) — nothing read`)
    }
  } finally {
    await ctx.close().catch(() => {})
    await handCtx.close().catch(() => {})
  }
}
