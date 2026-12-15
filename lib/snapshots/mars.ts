// ─── MARS auction price snapshot writer (cron / local seed) ──────────────────────────
//
// Fetches the fresh anchor barns from the USDA AMS Market News API (marsapi) and UPSERTS
// one row per barn into public.mars_price_snapshots (migration 024) — the HerdEstimate's
// price source. PUBLIC reference data, so it writes with the SERVICE-ROLE client (never the
// SSR/anon client). Block 54c: runs on Vercel's scheduler (/api/cron/mars-snapshot, weekdays
// 05:00 UTC); the GitHub workflow is the manual backup, and it seeds locally. Mirrors
// scripts/news-snapshot.ts (own client, idempotent upsert, --dry-run, ingested_at heartbeat).
//
//   Local seed:  npx tsx scripts/mars-snapshot.ts
//   Dry run:     npx tsx scripts/mars-snapshot.ts --dry-run   (fetch+parse+print, write NOTHING)
//   CI:          same, with AMS_MARS_API_KEY + SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in env.
//
// FRESHNESS IS ROW-LEVEL: report_date = the MAX report_date in the PRICED section, never the
// catalog/publish date (dead barns lie via catalog date — Riverton proved it in recon). We
// keep ONLY the rows on that newest date. SECTION SELECTION: the priced section is the array
// whose rows carry avg_price/avg_weight — NOT the largest array, NOT a narrative section
// (the Direct-report trap). NEVER print or commit AMS_MARS_API_KEY.

// Block 54c: this is the job's body. scripts/mars-snapshot.ts (the manual backup, which
// loads .env first) and /api/cron/mars-snapshot (the schedule) both call run() and nothing
// else. A failure THROWS — the script exits non-zero on it, the route answers 500.

// ─── The three validated anchor barns (hardcoded — we don't depend on MARS metadata for
// barn_name/city/state). slug_id is the MARS report slug and the table's natural key. ──────
interface Barn {
  slug: string
  barn_name: string
  city: string
  state: string // 2-letter
}
const BARNS: Barn[] = [
  { slug: '1777', barn_name: 'Billings Livestock Commission',   city: 'Billings',    state: 'MT' }, // Thu
  { slug: '1774', barn_name: 'Public Auction Yards',            city: 'Billings',    state: 'MT' }, // Wed
  { slug: '1773', barn_name: 'Miles City Livestock Commission', city: 'Miles City',  state: 'MT' }, // Tue
]

const REPORT_URL = (slug: string) =>
  `https://marsapi.ams.usda.gov/services/v1.2/reports/${slug}?allSections=true`
const REQ_TIMEOUT = 60_000 // allSections is multi-MB (24k+ history rows) — give it room

// Basic auth: key as username, empty password. Built once; NEVER logged.
function auth(): string {
  const KEY = process.env.AMS_MARS_API_KEY
  if (!KEY) throw new Error('Missing AMS_MARS_API_KEY — set it in .env.local (local), as a CI secret, or in the project env.')
  return 'Basic ' + Buffer.from(`${KEY}:`).toString('base64')
}

// ─── Coercion helpers (MARS fields arrive as numbers OR numeric strings OR absent) ──────
type Raw = Record<string, unknown>

function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string') {
    const n = parseFloat(v.replace(/[$,\s]/g, ''))
    return Number.isFinite(n) ? n : null
  }
  return null
}
function str(v: unknown): string | null {
  return v == null || v === '' ? null : String(v)
}
// 'MM/DD/YYYY' (or ISO) → epoch ms; NaN if unparseable (so a bad date is dropped, not maxed).
function dateMs(v: unknown): number {
  if (!v) return NaN
  const t = Date.parse(String(v).replace(/^(\d{2})\/(\d{2})\/(\d{4})/, '$3-$1-$2'))
  return Number.isNaN(t) ? NaN : t
}
function dateIso(v: unknown): string | null {
  const t = dateMs(v)
  return Number.isNaN(t) ? null : new Date(t).toISOString().slice(0, 10)
}
// JSON with object keys sorted at every level — the shape jsonb hands back, applied to
// both sides of a comparison so key order can never masquerade as a change.
function canonical(v: unknown): string {
  const norm = (x: unknown): unknown => Array.isArray(x) ? x.map(norm) : (x && typeof x === 'object') ? Object.fromEntries(Object.keys(x as Record<string, unknown>).sort().map(k => [k, norm((x as Record<string, unknown>)[k])])) : x
  return JSON.stringify(norm(v))
}

function tsIso(v: unknown): string | null {
  if (!v) return null
  const t = Date.parse(String(v))
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

// Collect every array-of-objects in the response (for priced-section selection).
function collectArrays(node: unknown, out: Raw[][]): void {
  if (Array.isArray(node)) {
    if (node.length && node[0] && typeof node[0] === 'object' && !Array.isArray(node[0])) {
      out.push(node as Raw[])
    }
    for (const v of node) collectArrays(v, out)
  } else if (node && typeof node === 'object') {
    for (const k of Object.keys(node as Raw)) collectArrays((node as Raw)[k], out)
  }
}

// One stored priced row (matches the migration-024 jsonb element shape exactly).
interface PriceRow {
  commodity: string | null
  class: string | null
  frame: string | null
  price_unit: string | null // '$/cwt' vs '$/head' — REQUIRED to interpret avg_price (pairs/bred/fancy lots price per head)
  avg_weight: number | null
  avg_weight_min: number | null
  avg_weight_max: number | null
  avg_price: number | null
  avg_price_min: number | null
  avg_price_max: number | null
  head_count: number | null
  receipts: number | null
  receipts_week_ago: number | null
  receipts_year_ago: number | null
  lot_desc: string | null
  weight_break_low: number | null
  weight_break_high: number | null
  // Block 2.5 A5 — cull cows and bulls kept distinct: the grade ("Breaker 75-80%",
  // "Boner 80-85%", "Lean 85-90%"), the dressing ("High" / "Average" / "Low") and the
  // yield grade travel with the row. Null on rows captured before 2026-09-05.
  quality_grade: string | null
  dressing: string | null
  yield_grade: string | null
  muscle_grade: string | null
}
function mapRow(r: Raw): PriceRow {
  return {
    commodity:          str(r.commodity),
    class:              str(r.class),
    frame:              str(r.frame),
    price_unit:         str(r.price_unit),
    avg_weight:         toNum(r.avg_weight),
    avg_weight_min:     toNum(r.avg_weight_min),
    avg_weight_max:     toNum(r.avg_weight_max),
    avg_price:          toNum(r.avg_price),
    avg_price_min:      toNum(r.avg_price_min),
    avg_price_max:      toNum(r.avg_price_max),
    head_count:         toNum(r.head_count),
    receipts:           toNum(r.receipts),
    receipts_week_ago:  toNum(r.receipts_week_ago),
    receipts_year_ago:  toNum(r.receipts_year_ago),
    lot_desc:           str(r.lot_desc),
    weight_break_low:   toNum(r.weight_break_low),
    weight_break_high:  toNum(r.weight_break_high),
    quality_grade:      naNull(str(r.quality_grade_name)),
    dressing:           naNull(str(r.dressing)),
    yield_grade:        naNull(str(r.yield_grade)),
    muscle_grade:       naNull(str(r.muscle_grade)),
  }
}
// MARS writes 'N/A' where a field does not apply — that is absence, not a grade.
function naNull(v: string | null): string | null {
  return v == null || /^n\/?a$/i.test(v.trim()) ? null : v
}

interface BarnSnapshot {
  report_date: string // newest row-level date, ISO 'YYYY-MM-DD'
  as_of: string | null
  rows: PriceRow[]
  row_count: number
}

// ─── Retry with backoff (2026-09-06) — a transient MARS outage must not page anyone.
// A 5xx, 408, 429, a network error, or a timeout is retried RETRY_DELAYS_MS.length more
// times with the listed waits between attempts (30 s, then 120 s: a five-minute hiccup
// is absorbed, a real outage still fails once and emails). Any other 4xx is a
// definitive refusal and fails at once. Worst case per barn ≈ 3 × 60 s + 150 s, well
// inside the workflow's 10-minute limit; barns fetch in parallel.
const RETRY_DELAYS_MS = [30_000, 120_000]
const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms))
function transient(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  const http = /^HTTP (\d{3})$/.exec(msg)
  if (http) { const code = Number(http[1]); return code >= 500 || code === 408 || code === 429 }
  return true // network error / abort (timeout) / DNS
}

async function fetchBarn(barn: Barn): Promise<BarnSnapshot> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetchBarnOnce(barn)
    } catch (err) {
      const last = attempt >= RETRY_DELAYS_MS.length
      if (last || !transient(err)) throw err
      const wait = RETRY_DELAYS_MS[attempt]
      console.log(`  … ${barn.slug} ${barn.barn_name} — ${err instanceof Error ? err.message : err}; retry ${attempt + 1}/${RETRY_DELAYS_MS.length} in ${wait / 1000}s`)
      await sleep(wait)
    }
  }
}

async function fetchBarnOnce(barn: Barn): Promise<BarnSnapshot> {
  const res = await fetch(REPORT_URL(barn.slug), {
    headers: { Authorization: auth(), Accept: 'application/json' },
    signal: AbortSignal.timeout(REQ_TIMEOUT),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const json: unknown = await res.json()

  // PRICED section = the array whose rows carry avg_price (NOT largest, NOT narrative).
  const arrays: Raw[][] = []
  collectArrays(json, arrays)
  const priced = arrays
    .filter(a => Object.keys(a[0]).some(k => /avg_price/i.test(k)))
    .sort((a, b) => b.length - a.length)[0]
  if (!priced) throw new Error('no priced section (no rows carry avg_price)')

  // Freshness = MAX row-level report_date in the priced section; keep ONLY that date's rows.
  let newestMs = -Infinity
  for (const r of priced) {
    const ms = dateMs(r.report_date)
    if (!Number.isNaN(ms) && ms > newestMs) newestMs = ms
  }
  if (newestMs === -Infinity) throw new Error('no parseable report_date in priced rows')
  const report_date = new Date(newestMs).toISOString().slice(0, 10)

  const keptRaw = priced.filter(r => dateIso(r.report_date) === report_date)
  const rows = keptRaw.map(mapRow)
  const as_of = tsIso(keptRaw[0]?.published_date)

  return { report_date, as_of, rows, row_count: rows.length }
}

// ─── Service-role client (real-write path only — dry-run never touches Supabase) ────────
async function makeClient() {
  const { createClient } = await import('@supabase/supabase-js')
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) {
    throw new Error('Missing SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  }
  type RealtimeOpts = NonNullable<NonNullable<Parameters<typeof createClient>[2]>['realtime']>
  class NoopWebSocket { constructor() { throw new Error('realtime is disabled in mars-snapshot') } }
  return createClient(url, key, {
    auth: { persistSession: false },
    realtime: { transport: NoopWebSocket as unknown as RealtimeOpts['transport'] },
  })
}

function fmt(n: number | null): string {
  return n == null ? '—' : String(n)
}

export interface MarsRun { dryRun: boolean; barns: { slug: string; ok: boolean; report_date?: string; rows?: number; err?: string }[]; written: number }

export async function run({ dryRun = false }: { dryRun?: boolean } = {}): Promise<MarsRun> {
  auth()   // a missing key fails before anything is fetched, as it always did
  console.log(`\n[mars-snapshot] fetching ${BARNS.length} anchor barns${dryRun ? ' (DRY RUN)' : ''} …`)

  const results = await Promise.all(
    BARNS.map(async barn => {
      try {
        return { barn, snap: await fetchBarn(barn), ok: true as const }
      } catch (err) {
        return { barn, ok: false as const, err: err instanceof Error ? err.message : String(err) }
      }
    }),
  )

  for (const r of results) {
    if (r.ok) {
      const ageDays = Math.round((Date.now() - Date.parse(`${r.snap.report_date}T00:00:00Z`)) / 86_400_000)
      console.log(
        `  ✓ ${r.barn.slug} ${r.barn.barn_name} (${r.barn.city}, ${r.barn.state}) — ` +
        `report_date ${r.snap.report_date} (${ageDays}d old) · ${r.snap.row_count} priced rows`,
      )
    } else {
      console.log(`  ✗ ${r.barn.slug} ${r.barn.barn_name} — FAILED: ${r.err}`)
    }
  }

  const good = results.filter((r): r is Extract<typeof r, { ok: true }> => r.ok)
  if (good.length === 0) {
    throw new Error(`every barn failed — writing nothing. ${results.map(r => `${r.barn.slug}: ${r.ok ? 'ok' : r.err}`).join(' · ')}`)
  }
  const barns = results.map(r => (r.ok ? { slug: r.barn.slug, ok: true, report_date: r.snap.report_date, rows: r.snap.row_count } : { slug: r.barn.slug, ok: false, err: r.err }))

  if (dryRun) {
    for (const { barn, snap } of good) {
      // commodity × class distribution — quick sanity that the section + mapping are right.
      const dist = new Map<string, number>()
      for (const row of snap.rows) {
        const k = `${row.commodity ?? '?'} / ${row.class ?? '?'}`
        dist.set(k, (dist.get(k) ?? 0) + 1)
      }
      console.log(`\n[${barn.slug}] ${barn.barn_name} — ${barn.city}, ${barn.state}`)
      console.log(`   report_date ${snap.report_date} · as_of ${snap.as_of ?? '—'} · ${snap.row_count} rows`)
      console.log(`   distribution: ${[...dist.entries()].map(([k, n]) => `${k}×${n}`).join(' · ')}`)
      // Sample a SPREAD across commodities so the mapping is visible on the rows that matter
      // most: feeder steers/heifers carry frame + weight_break (the HerdEstimate's main path).
      const pick = (p: (r: PriceRow) => boolean) => snap.rows.find(p)
      const sample = [
        pick(r => !!r.commodity?.includes('Feeder') && r.class === 'Steers'),
        pick(r => !!r.commodity?.includes('Feeder') && r.class === 'Heifers'),
        pick(r => !!r.commodity?.includes('Replacement')),
        pick(r => !!r.commodity?.includes('Slaughter')),
      ].filter((r): r is PriceRow => !!r)
      for (const r of (sample.length ? sample : snap.rows.slice(0, 3))) {
        console.log(
          `     • ${r.commodity ?? '?'} | ${r.class ?? '?'} | ${r.frame ?? '—'} | ` +
          `wt ${fmt(r.avg_weight)} (${fmt(r.avg_weight_min)}-${fmt(r.avg_weight_max)}) lb | ` +
          `$${fmt(r.avg_price)} (${fmt(r.avg_price_min)}-${fmt(r.avg_price_max)}) ${r.price_unit ?? '?'} | ` +
          `${fmt(r.head_count)} hd | brk ${fmt(r.weight_break_low)}-${fmt(r.weight_break_high)} | ` +
          `${r.lot_desc ?? '—'} | rcpts ${fmt(r.receipts)} (wk ${fmt(r.receipts_week_ago)}, yr ${fmt(r.receipts_year_ago)})`,
        )
      }
    }
    console.log('\n[mars-snapshot] DRY RUN — nothing written.\n')
    return { dryRun, barns, written: 0 }
  }

  // Real write — upsert one row per successful barn. ingested_at set EXPLICITLY (not the
  // column default, which fires only on INSERT) so MAX(ingested_at) advances on every run's
  // UPDATE and tracks pipeline health (mirrors news_items). slug_id is the natural key.
  const db = await makeClient()
  const now = new Date().toISOString()
  const payload = good.map(({ barn, snap }) => ({
    slug_id:     barn.slug,
    barn_name:   barn.barn_name,
    city:        barn.city,
    state:       barn.state,
    report_date: snap.report_date,
    as_of:       snap.as_of,
    source:      'USDA MARS',
    rows:        snap.rows,
    row_count:   snap.row_count,
    ingested_at: now,
  }))

  const { data, error } = await db
    .from('mars_price_snapshots')
    .upsert(payload, { onConflict: 'slug_id' })
    .select('slug_id, barn_name, report_date, row_count, ingested_at')
  if (error) {
    throw new Error(`upsert failed: ${error.message}`)
  }
  // Log the PERSISTED rows (the table's own response) as the write receipt — confirms what
  // landed, not just what we sent.
  const landed = (data ?? []) as Array<{ slug_id: string; barn_name: string; report_date: string; row_count: number }>
  console.log(`\n[mars-snapshot] upserted ${landed.length || payload.length} barn snapshot(s) ✓`)
  for (const r of landed) {
    console.log(`  ${r.slug_id} ${r.barn_name} — report_date ${r.report_date} · ${r.row_count} rows`)
  }

  // ── Append to mars_price_history (Trend's price history). ADDITIVE + WRAPPED: a failure here
  // logs and continues — it must NEVER fail the snapshot upsert above (the live HerdEstimate
  // read path) or the run. One immutable row per barn per sale date (idempotent re-write).
  try {
    const history = good.map(({ barn, snap }) => ({
      slug_id: barn.slug, barn_name: barn.barn_name, city: barn.city, state: barn.state,
      report_date: snap.report_date, as_of: snap.as_of, source: 'USDA MARS',
      rows: snap.rows, row_count: snap.row_count,
    }))
    // Block 2.5 B2 — never overwrite an observation. For each barn-date: no row → insert
    // revision 1; identical rows → nothing; changed rows → insert revision n+1 and mark the
    // prior row superseded_by the new id. Falls back to the old upsert until migration 047
    // adds the revision columns (detected by the column error), so a stale DB never blocks
    // the snapshot.
    let appended = 0, unchanged = 0, revised = 0
    for (const h of history) {
      const { data: prior, error: priorErr } = await db
        .from('mars_price_history')
        .select('id, revision, rows')
        .eq('slug_id', h.slug_id).eq('report_date', h.report_date)
        .is('superseded_by', null)
        .order('revision', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (priorErr && /revision|superseded_by/.test(priorErr.message)) {
        const { error: legacyErr } = await db.from('mars_price_history').upsert(history, { onConflict: 'slug_id,report_date' })
        if (legacyErr) console.error('[mars-snapshot] history upsert (pre-047) failed:', legacyErr.message)
        else console.log(`[mars-snapshot] history (pre-047 upsert): ${history.length} barn-date row(s) ✓ — run migration 047 to keep revisions`)
        appended = -1
        break
      }
      if (priorErr) { console.error('[mars-snapshot] history read failed:', priorErr.message); continue }
      // Compare CANONICAL forms: Postgres jsonb reorders object keys (shortest first, then
      // alphabetical) on write, so rows read back never stringify equal to the freshly
      // mapped objects — every run looked "revised" (2026-09-07, revisions 2 and 3 were
      // byte-identical). Keys are sorted on both sides; row order is kept (a reordered
      // report IS a revision).
      if (prior && canonical(prior.rows) === canonical(h.rows)) { unchanged++; continue }
      const revision = prior ? (prior.revision as number) + 1 : 1
      const { data: inserted, error: insErr } = await db
        .from('mars_price_history')
        .insert({ ...h, revision })
        .select('id')
        .single()
      if (insErr) { console.error('[mars-snapshot] history insert failed:', insErr.message); continue }
      if (prior) {
        const { error: supErr } = await db.from('mars_price_history').update({ superseded_by: inserted.id }).eq('id', prior.id)
        if (supErr) console.error('[mars-snapshot] superseded_by update failed:', supErr.message)
        revised++
      } else appended++
    }
    if (appended >= 0) console.log(`[mars-snapshot] history: ${appended} new, ${revised} revised (prior rows kept), ${unchanged} unchanged ✓`)
  } catch (err) {
    console.error('[mars-snapshot] history append threw (snapshot unaffected):', err instanceof Error ? err.message : err)
  }

  console.log('')
  return { dryRun, barns, written: landed.length || payload.length }
}
