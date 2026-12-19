import { Suspense } from 'react'
import type { LfpEligibilityResult } from '@/lib/lfp-eligibility'
import { estimateForLossYear, rateNotPostedWords } from '@/lib/lfp-payment'
import type { LfpLossYear } from '@/lib/lfp-year'
import LfpNotConfirmed from '@/app/components/LfpNotConfirmed'
import { getLfpDelta } from '@/lib/lfp-delta'
import LfpDisclaimer from '@/app/components/LfpDisclaimer'
import LfpEstimateNote from '@/app/components/LfpEstimateNote'
import { Card } from '@/app/components/ui/Card'
import { isUrgent, fmtDeadlineLong, fmtVerifiedMonth } from '@/lib/programDates'

// ─── LFP hero — THE single contextual LFP card of the drought view ─────────────
// A1 absorbed the old TriggeredBanner into this card: one hero line per enforcement
// state (dollar / pending-amber / building-countdown) plus the banner's CTA row
// (signup-closes date + FSA checklist link when official; FSA-office guidance when
// pending). READS ENGINE OUTPUT ONLY (computeLfpEligibility result + estimatePayment)
// — no tier/week/payment logic reimplemented.
//
// The "View FSA checklist" link targets #eligibility-math (the accordion wrapper in
// page.tsx) — a stable anchor. The old #action-cards target only exists while the
// accordion is OPEN, so scrolling to it was a silent no-op most of the time.
//
// Visual hierarchy (consumer-money-app restraint, existing brand):
//   • The HERO LINE — the dollar figure when triggered, else the D2 countdown — is the
//     largest element by a wide margin, in forest green, with generous air around it.
//   • County name + a small, calm severity chip (USDM D-scale color) orient above it.
//   • The plain-language line and the FSA caveat + as-of stay small, gray, and recessive.
//   • One flat card, one accent (forest green) for the hero, whitespace is the polish.
// Sober financial status — never a game. Progress-tracker + delta placeholders unchanged.

// Block 61: `year` is the loss year this card is about and `today` the day the page
// was drawn for — both from lib/lfp-year.ts by way of the shell. The card reads no
// clock of its own.
interface LfpHeroProps {
  eligibility: LfpEligibilityResult
  countyName:  string
  year:        LfpLossYear
  today:       string
}

// Display label for the engine's maxTier (+ current streak) — a label for a number the
// engine already produced, NOT tier logic.
function severityLabel(maxTier: number, currentD2Streak: number): string {
  if (maxTier >= 5)        return 'D4 Exceptional'
  if (maxTier >= 3)        return 'D3 Extreme'
  if (maxTier >= 1)        return 'D2 Severe'
  if (currentD2Streak > 0) return 'D2 Severe'
  return 'No D2+ trigger'
}

// USDM D-scale colors for the small severity chip — the standard drought-category color
// (semantic, not decoration). Kept calm: a faint tint, a solid dot, dark readable text.
function severityChip(label: string): { dot: string; text: string; bg: string } {
  switch (label) {
    case 'D4 Exceptional': return { dot: '#730000', text: '#730000', bg: 'rgba(115,0,0,0.07)' }
    case 'D3 Extreme':     return { dot: '#E60000', text: '#B00000', bg: 'rgba(230,0,0,0.07)' }
    case 'D2 Severe':      return { dot: '#FFAA00', text: '#8A5A00', bg: 'rgba(255,170,0,0.12)' }
    default:               return { dot: '#1B4332', text: '#1B4332', bg: 'rgba(27,67,50,0.06)' }
  }
}

function fmtAsOf(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })
}

// The LFP application deadline line under the triggered CTA. Reads
// lib/programDates.ts ONLY — never the grazing period (its end date is when
// grazing stops, not when FSA stops taking applications; the two were confused
// before Block 1). Urgent phrasing only inside the 60-day window; otherwise the
// plain date with the month it was last verified. No row → honest FSA-office copy.
function LfpDeadlineLine({ year, today }: { year: LfpLossYear; today: string }) {
  const d = year.deadline
  const lossYear = year.lossYear
  if (!d) {
    return <>Ask your FSA office for the application deadline for {lossYear} losses.</>
  }
  if (isUrgent(d, today)) {
    return <>Don&apos;t wait — applications for {lossYear} losses are due {fmtDeadlineLong(d.deadline)}.</>
  }
  return <>Applications for {lossYear} losses are due {fmtDeadlineLong(d.deadline)} · verified {fmtVerifiedMonth(d)}.</>
}

// "Find your county FSA office" — USDA service-center locator. Shown on the pending
// CTA row, where the only honest next step is to check with the local office directly.
const FSA_OFFICE_LOCATOR = 'https://www.farmers.gov/working-with-us/service-center-locator'

// Faithful short form of the engine's own tier label for the schedule rows (display only).
function shortLabel(label: string): string {
  return label.replace(' during the grazing period', '').replace(' (OBBBA 2025)', '')
}

// ─── Progress tracker — the core mechanic ──────────────────────────────────────
// Shows where the county OBJECTIVELY STANDS in the real LFP tier ladder the engine
// reports. A sober status tracker, never a game — the ladder climbs only because
// drought worsened (hardship, reported factually), never a thing to want or chase.
//
// HONEST PROGRESS: the engine's result exposes a granular "how close" only for Tier 1
// (currentD2Streak vs 4 CONSECUTIVE D2 weeks) — shown as a segmented bar. For the other
// tiers (7-of-8-week, any-time, N-non-consecutive-week rules) it reports only the
// triggered flag, so we render the discrete payout SCHEDULE and the next threshold's real
// rule as text — we do NOT fake a clean consecutive-week bar where the logic isn't.
function ProgressTracker({ eligibility }: { eligibility: LfpEligibilityResult }) {
  const { maxTier, payments, tiers, currentD2Streak, weeksUntilTier1 } = eligibility

  // PRE-TRIGGER (primary state): the consecutive-week build toward the first payment.
  if (maxTier === 0) {
    const filled = Math.min(Math.max(currentD2Streak, 0), 4)
    const left   = weeksUntilTier1 ?? 4
    return (
      <div className="space-y-3">
        <p className="font-dm-sans text-[14px] font-medium uppercase tracking-wider text-secondary-ink">
          Path to your first LFP payment
        </p>
        <div className="flex gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3].map(i => (
            <div key={i} className={`h-2 flex-1 rounded-full ${i < filled ? 'bg-forest-green' : 'bg-forest-green/10'}`} />
          ))}
        </div>
        <p className="font-dm-sans text-[16px] text-secondary-ink">
          <span className="font-medium tabular-nums text-forest-green">{filled}</span> of 4 consecutive D2 (Severe) weeks
        </p>
        <p className="font-dm-sans text-[16px] leading-relaxed text-secondary-ink">
          {currentD2Streak > 0
            ? `${left} more consecutive week${left !== 1 ? 's' : ''} of D2 would trigger Tier 1 — 1 monthly payment.`
            : 'Four consecutive weeks of D2 (Severe) drought would trigger Tier 1 — 1 monthly payment.'}
        </p>
      </div>
    )
  }

  // TRIGGERED / CLIMBING: the real payout schedule. Tiers in effect are forest green; the
  // current tier is marked; tiers not yet in effect are muted. No granular bar (see above).
  const pending  = eligibility.enforcement === 'pending_obbba'
  const nextTier = maxTier < 6 ? tiers[maxTier] : null  // tiers[] 0-indexed; tiers[maxTier] = tier maxTier+1
  return (
    <div className="space-y-3">
      <p className="font-dm-sans text-[14px] font-medium uppercase tracking-wider text-secondary-ink">
        {pending ? 'LFP tier ladder (OBBBA — pending FSA)' : 'LFP payout schedule'}
      </p>
      <ol>
        {tiers.map(t => {
          const reached = t.triggered
          const current = t.tier === maxTier
          return (
            <li
              key={t.tier}
              className={`flex items-center justify-between gap-3 border-l-2 py-2 pl-3 ${reached ? 'border-forest-green' : 'border-forest-green/10'}`}
            >
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-dm-sans text-[16px]">
                <span className={reached ? 'font-medium text-forest-green' : 'text-secondary-ink'}>
                  {shortLabel(t.label)}
                </span>
                {current && (
                  <span className="font-dm-sans text-[14px] font-medium uppercase tracking-wide text-secondary-ink">
                    Current
                  </span>
                )}
              </span>
              <span className={`shrink-0 font-dm-sans text-[16px] tabular-nums ${reached ? 'text-forest-green' : 'text-secondary-ink'}`}>
                {t.payments} pmt{t.payments !== 1 ? 's' : ''}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="font-dm-sans text-[16px] leading-relaxed text-secondary-ink">
        {pending
          ? `Your county meets the Tier ${maxTier} threshold under OBBBA's new D2 rule, but FSA hasn't implemented it yet — so it's not officially triggered.`
          : `Your county has reached Tier ${maxTier} — ${payments} monthly payment${payments !== 1 ? 's' : ''}. You're paid at your highest qualifying tier.`}
        {nextTier
          ? ` Tier ${nextTier.tier} requires ${shortLabel(nextTier.label)} (${nextTier.payments} payment${nextTier.payments !== 1 ? 's' : ''}).`
          : ' This is the highest tier.'}
      </p>
    </div>
  )
}

// ─── Delta line — honest week-over-week change from the snapshot store ──────────
// Empty/quiet by design: until snapshots accumulate for a county, this renders NOTHING
// (a complete non-event). Any missing data / read failure → nothing, never a fabricated
// number. The basis is the stored monotonic figures (see lib/lfp-delta.ts).

function sincePhrase(priorWeek: string, currentWeek: string): string {
  const days = (new Date(`${currentWeek}T00:00:00`).getTime() - new Date(`${priorWeek}T00:00:00`).getTime()) / 86_400_000
  return days <= 8 ? 'since last Thursday' : `since the week of ${fmtAsOf(priorWeek)}`
}

async function DeltaLine({ fips, official, lossYear }: { fips: string; official: boolean; lossYear: number }) {
  const delta = await getLfpDelta(fips, lossYear)   // this card's year only — never a week from another year
  if (!delta) return null   // graceful empty state — render nothing at all

  // No "↑ $X" climb on a non-official county — a money delta would imply a payment that
  // FSA hasn't recognized yet. Streak / unchanged / tracking_begins are honest in any state.
  if (!official && delta.kind === 'money') return null

  let text: string
  switch (delta.kind) {
    case 'tracking_begins':
      text = 'Tracking begins this week.'
      break
    case 'money':
      text = `↑ $${Math.round(delta.dollars).toLocaleString()} ${sincePhrase(delta.priorWeek, delta.currentWeek)}.`
      break
    case 'streak':
      text = `+${delta.weeks} week${delta.weeks !== 1 ? 's' : ''} of D2 ${sincePhrase(delta.priorWeek, delta.currentWeek)}.`
      break
    case 'unchanged':
      text = `Unchanged ${sincePhrase(delta.priorWeek, delta.currentWeek)}.`
      break
  }
  // A dollar here is an LFP dollar like any other: the not-confirmed line sits with it.
  if (delta.kind === 'money') {
    return (
      <div data-audit="lfp-money">
        <p className="font-dm-sans text-[16px] text-secondary-ink">{text}</p>
        <LfpNotConfirmed />
      </div>
    )
  }
  return <p className="font-dm-sans text-[16px] text-secondary-ink">{text}</p>
}

export default function LfpHero({ eligibility, countyName, year, today }: LfpHeroProps) {
  const { maxTier, payments, weeksUntilTier1, currentD2Streak, tiers, dataAsOf } = eligibility

  // Three-way FSA-enforcement state. 'pending_obbba' = county meets OBBBA's new D2 threshold
  // but FSA hasn't loaded it into the 2026 maps, so the hero makes NO dollar / "qualifies" /
  // "reached" claim (the same principle Commit 3 applied to the banner above). The estimate
  // stays a TRUE value — we simply don't compute or show it when not officially triggered.
  const official = eligibility.enforcement === 'officially_eligible'
  const pending  = eligibility.enforcement === 'pending_obbba'

  // County-level / 100-head adult-beef REFERENCE figure — the same basis as the dashboard
  // banner and the OG card. Never a personalized number. Computed ONLY when official.
  // At THIS loss year's own FSA rate, or null: a 2026 rate is never shown as 2027's.
  const refEstimate = official && payments > 0
    ? estimateForLossYear(year.lossYear, 'beef_adult', 100, payments)
    : null
  // A period that has not begun has nothing measured in it — the card says when it starts.
  const notStarted = eligibility.periodStatus === 'not_started'
  const startsOn = fmtAsOf(eligibility.grazingPeriod.startDate)

  const tierLabel = tiers.find(t => t.tier === maxTier)?.label ?? ''
  const weeksLeft = weeksUntilTier1 ?? 4
  const sev       = severityLabel(maxTier, currentD2Streak)
  const chip      = severityChip(sev)

  return (
    <Card as="section" shadow="soft" className="p-6 sm:p-8" data-audit="lfp-hero" data-lfp-day={today} data-loss-year={year.lossYear}>

      {/* a. County + severity chip — small, orienting, above the hero */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className="font-dm-sans text-[16px] font-medium text-secondary-ink">
          {countyName}
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-dm-sans text-[14px] font-medium"
          style={{ backgroundColor: chip.bg, color: chip.text }}
        >
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: chip.dot }} />
          {sev}
        </span>
      </div>

      {/* b. HERO LINE — largest element by a wide margin, forest green, generous air */}
      <div className="mt-7 sm:mt-8">
        {official && refEstimate ? (
          <div data-audit="lfp-money">
            <p className="type-main-number text-ink" data-audit="lfp-dollar">
              ~${Math.round(refEstimate.cappedEstimate).toLocaleString()}
            </p>
            <p className="mt-3 font-dm-sans text-[16px] text-secondary-ink">
              estimated LFP payment · {year.lossYear} losses · {refEstimate.rateYear} FSA rate
            </p>
            <div className="mt-2"><LfpNotConfirmed /></div>
          </div>
        ) : official ? (
          <>
            <p className="max-w-md font-fraunces text-3xl font-semibold leading-tight tracking-tight text-forest-green sm:text-4xl">
              {payments} monthly LFP payment{payments !== 1 ? 's' : ''} · {year.lossYear} losses
            </p>
            <p className="mt-3 font-dm-sans text-[16px] text-ink" data-audit="lfp-rate-not-posted">
              {rateNotPostedWords(year.lossYear)}
            </p>
          </>
        ) : notStarted ? (
          <p className="max-w-md font-fraunces text-3xl font-semibold leading-tight tracking-tight text-forest-green sm:text-4xl" data-audit="lfp-not-started">
            The {year.lossYear} grazing period starts {startsOn}
          </p>
        ) : pending ? (
          // Pending-amber hero line — the amber grammar every pending surface uses.
          <p className="max-w-md font-fraunces text-3xl font-semibold leading-tight tracking-tight text-amber-900 sm:text-4xl">
            Meets the new OBBBA D2 threshold — not yet official
          </p>
        ) : (
          <p className="max-w-md font-fraunces text-3xl font-semibold leading-tight tracking-tight text-forest-green sm:text-4xl">
            {weeksLeft} week{weeksLeft !== 1 ? 's' : ''} of D2 from your first LFP payment
          </p>
        )}
      </div>

      {/* c. Plain-language line — small, gray, money/decision framing under the hero */}
      <p className="mt-4 max-w-xl font-dm-sans text-[16px] leading-relaxed text-secondary-ink">
        {official
          ? `Your county qualifies for ${payments} monthly LFP payment${payments !== 1 ? 's' : ''} — ${tierLabel}.${refEstimate ? ' Estimate assumes ~100 head of adult beef cattle; your herd may differ.' : ''}`
          : notStarted
            ? 'Nothing is measured before then.'
          : pending
            ? `Your county meets the new OBBBA D2 threshold (4+ consecutive weeks of D2). It's not officially triggered until FSA loads the updated rules into its maps — so there's no payment estimate yet.`
            : currentD2Streak > 0
              ? `Your county is in D2 (Severe) drought — ${currentD2Streak} consecutive week${currentD2Streak !== 1 ? 's' : ''} so far. Four consecutive weeks triggers your first LFP payment.`
              : `Your county isn't in a qualifying drought yet. Four consecutive weeks of D2 (Severe) drought triggers the first LFP payment.`}
      </p>

      {/* c2. CTA row — absorbed from the old TriggeredBanner. Official: the triggered
          claim + signup window + checklist link. Pending: the FSA-office guidance (the
          checklist itself is official-only in ProgramStatus, so no dead link here). */}
      {official && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-lg bg-forest-green/[0.06] px-4 py-3">
          <div>
            <p className="font-dm-sans text-[16px] font-medium text-forest-green">
              Tier {maxTier} triggered — FSA signup is open now.
            </p>
            <p className="mt-0.5 font-dm-sans text-[14px] text-secondary-ink">
              <LfpDeadlineLine year={year} today={today} />
            </p>
          </div>
          <a
            href="#eligibility-math"
            className="shrink-0 rounded-lg bg-forest-green px-4 py-2.5 font-dm-sans text-[16px] font-semibold text-white hover:bg-forest-green/90 transition-colors"
          >
            View FSA checklist →
          </a>
        </div>
      )}
      {pending && (
        <div className="mt-6 rounded-lg bg-amber-50 px-4 py-3 border border-amber-200">
          <p className="font-dm-sans text-[16px] leading-relaxed text-amber-800">
            Expected to qualify once FSA updates — keep your records, and{' '}
            <a
              href={FSA_OFFICE_LOCATOR}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center font-semibold text-amber-900 underline hover:text-amber-700"
            >
              check with your county FSA office
            </a>.
          </p>
        </div>
      )}

      {/* d. Progress tracker — the core mechanic (slice 3). Reads engine output only. */}
      {/* e. Delta — placeholder unchanged (filled in slice 4). */}
      <div className="mt-8 space-y-6">
        {!notStarted && <ProgressTracker eligibility={eligibility} />}
        {/* e. Delta — renders nothing until snapshots accumulate (empty state = non-event). */}
        <Suspense fallback={null}>
          <DeltaLine fips={eligibility.fips} official={official && !!refEstimate} lossYear={year.lossYear} />
        </Suspense>
      </div>

      {/* f. FSA "estimate only" caveat + full disclaimer + as-of — small, gray, recessive
          (every state). LfpDisclaimer moved here from the old TriggeredBanner so the
          drought view keeps the verbatim FSA-final-determination caveat. */}
      <div className="mt-6 space-y-1.5 border-t border-forest-green/[0.08] pt-4">
        <LfpEstimateNote />
        <LfpDisclaimer />
        <p className="font-dm-sans text-[14px] text-secondary-ink">
          Drought data {dataAsOf ? `as of ${fmtAsOf(dataAsOf)}` : '— no current reading on file'}.
        </p>
      </div>
    </Card>
  )
}
