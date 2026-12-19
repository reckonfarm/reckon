import { readProgramAlerts } from './ProgramAlertsAsync'
import { cropLabel, deadlineName, typeLabel } from './DeadlineCountdownCard'

// ─── Money that needs action — one line on Today (Block 52, ruling 1) ────────
// A program deadline inside thirty days, or a program change this person has
// not marked seen. One line, never two: the nearest deadline when there is
// one, else the newest change. It links to Weather › Programs, where the cards
// and their Seen it are. Nothing to say renders nothing, and no space is held
// for it — most mornings it is not there.
//
// The read is the programs', not the ranch's, so it sits in its own boundary
// and Your place never waits for it.

const WINDOW_DAYS = 30
const AGENCY: Record<string, string> = { fsa_acreage: 'FSA', rma_acreage: 'RMA', lfp: 'FSA' }
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const away = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : `${n} days`)

export default async function MoneyLine({ countyId, fips, countyName, userId }: { countyId: number; fips: string; countyName: string; userId: string }) {
  const res = await readProgramAlerts(countyId, fips, countyName, userId).catch(() => null)
  if (!res) return null
  const due = res.deadlines.status === 'ok'
    ? res.deadlines.deadlines.filter(d => d.daysUntil >= 0 && d.daysUntil <= WINDOW_DAYS).sort((a, b) => a.daysUntil - b.daysUntil)[0] ?? null
    : null
  // A deadline's own 30 / 7 / 1-day alert is the same fact as the deadline line.
  const change = res.alerts.find(a => a.kind !== 'deadline') ?? null
  let words: string | null = null
  let kind = ''
  if (due) {
    const agency = AGENCY[due.crop_or_program]
    words = `${agency ? `${agency} · ${deadlineName(due)}` : `${cropLabel(due.crop_or_program)} ${typeLabel(due.deadline_type)}`} · ${day(due.deadline_date)} · ${away(due.daysUntil)}`
    kind = 'deadline'
  } else if (change) {
    // An LFP tier is FSA's to decide, wherever it is said.
    words = change.kind === 'lfp' ? `${change.headline} · FSA makes the final determination` : change.headline
    kind = change.kind
  }
  if (!words) return null
  return (
    <a href="/weather/programs" data-audit="today-money-line" data-kind={kind}
      className="flex min-h-[48px] items-center justify-between gap-3 rounded-xl border border-rule bg-surface px-4 py-2 font-dm-sans text-[17px] leading-snug text-ink hover:bg-forest-green/[0.03]">
      <span className="min-w-0">{words}</span>
      <span aria-hidden className="shrink-0 text-secondary-ink">›</span>
    </a>
  )
}
