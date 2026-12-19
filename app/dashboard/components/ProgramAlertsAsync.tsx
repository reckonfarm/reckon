import { createClient } from '@/lib/supabase-server'
import { createServiceClient } from '@/lib/supabase'
import { getOperationProfile } from '@/lib/operation-profile-service'
import { getUpcomingDeadlines } from '@/lib/rma-deadline-service'
import { buildProgramAlerts, cropsToStringArray, readDismissals, type DatedReading } from '@/lib/program-alerts'
import ProgramAlerts from './ProgramAlerts'

// ─── Change-only program alerts, streamed (Block A) ──────────────────────────
// Block 7.9's alerts — the drought reading moved, the LFP tier moved, a
// deadline came close — used to be computed in the shell's head, which meant
// the drought rows, the weekly LFP snapshots, the operation profile (for its
// crops), the deadlines and the dismissals were all read before Today's first
// byte. None of them is the ranch's own record. They are read here, inside the
// boundary the shell puts around this component, and the stack above paints
// without them. Nothing to say renders nothing, as before.
//
// Block 52: the cards left Today for Weather › Programs (`link={false}` there —
// a card on Programs does not link to Programs). Today keeps one line
// (MoneyLine), which makes this same read.
export default async function ProgramAlertsAsync({ countyId, fips, countyName, userId, link = true }: {
  countyId: number; fips: string; countyName: string; userId: string; link?: boolean
}) {
  const res = await readProgramAlerts(countyId, fips, countyName, userId).catch(() => null)
  if (!res) return null
  return <ProgramAlerts alerts={res.alerts} link={link} />
}

/** The alerts this person has not dismissed, and the deadlines they were built from. */
export async function readProgramAlerts(countyId: number, fips: string, countyName: string, userId: string) {
  const supabase = await createClient()
  const db = createServiceClient()
  const [{ data: readings }, { data: tiers }, profileResult] = await Promise.all([
    db.from('drought_data').select('week_date, d0, d1, d2, d3, d4').eq('county_id', countyId).order('week_date', { ascending: false }).limit(2),
    db.from('lfp_eligibility_snapshots').select('week_date, max_tier, program_year').eq('county_id', countyId).order('week_date', { ascending: false }).limit(2),
    getOperationProfile({ supabase, user: { id: userId } }),
  ])
  const crops = profileResult.status === 'ok' ? cropsToStringArray(profileResult.profile.crops) : null
  const [deadlines, seen] = await Promise.all([getUpcomingDeadlines(fips, crops), readDismissals(supabase, userId)])
  const r = (readings ?? []) as DatedReading[]
  // Block 61: a tier is compared only inside ONE loss year. The first week of a new
  // year beside the last week of the old one (2026 at tier 2, 2027 not begun) is not
  // a change, and must never read as "no longer meets an LFP tier".
  const snaps = (tiers ?? []) as { week_date: string; max_tier: number; program_year: number }[]
  const t = snaps.filter(s => s.program_year === snaps[0]?.program_year)
  const all = buildProgramAlerts({
    fips,
    countyName,
    latest: r[0] ?? null,
    prior: r[1] ?? null,
    lfpTier: t[0]?.max_tier ?? null,
    priorLfpTier: t[1]?.max_tier ?? null,
    deadlines,
  })
  return { alerts: all.filter(a => !seen.has(a.key)), deadlines }
}
