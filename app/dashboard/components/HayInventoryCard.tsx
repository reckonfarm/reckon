import { createClient } from '@/lib/supabase-server'
import { Card } from '@/app/components/ui/Card'
import Disclosure from '@/app/components/ui/Disclosure'
import { getHayLedger } from '@/lib/hay/queries'
import { planToTurnout } from '@/lib/hay/plan'
import { getTurnout, suggestedTurnout } from '@/lib/hay/turnout'
import HayToTurnout from './HayToTurnout'
import { explainOnHand, howLongWithheld, usualRateWords } from '@/lib/hay/explain'
import { fmtDay, plural, todayKey, ranchYearStart } from '@/lib/jobs/format'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import { LedgerPanel } from './LedgerTabs'
import HayOnHandTap from './HayOnHandTap'
import { NewUsualButton, UsualAsk, UsualLine } from './UsualFeeding'
import { usualAsk, usualTitle, usualWords } from '@/lib/hay/usual'
import ActivityRowItem from '@/app/components/ActivityRowItem'
import { fmtTime } from '@/lib/jobs/format'

// ─── Hay — what you stacked, what you fed, what's left if you counted ─────────
// Same shape as SeasonTotals: a self-contained server component on the
// user-scoped client that returns null when there is nothing behind it.
// Every number keeps its provenance on screen:
//   * On hand only with a counted baseline, labeled with that count's date —
//     never stacked − fed alone (the logs can't know what the stack held
//     before logging started). A negative on-hand is printed, not hidden, and
//     the note points at the baseline's AGE, not at the count being wrong:
//     "more fed than your Sep 1 count of 200 bales; log a new count." A
//     baseline older than STALE_BASELINE_DAYS gets the same quiet nudge.
//   * Stacked / fed say how many entries (and days) stand behind them.
//   * Burn rate is a rate over the whole trailing window and says how many
//     of those days actually had a line.
//   * A run-out date appears only when the ledger's gates pass, and only as
//     "around … at N bales/day over the last 14 days" — a projection with
//     its basis, never a fact. Otherwise the burn rate stands alone.
// A stat with nothing behind it doesn't render as a zero — it doesn't render.

function ranchDay(key: string): string {
  // 'YYYY-MM-DD' ranch day → "Tue, Sep 1, 2026" (noon local avoids any DST edge)
  return fmtDay(`${key}T12:00:00-06:00`)
}

// Past this, the arithmetic is still right but a fresh count is worth more
// than the sum — feeding losses, weather, and a bale here and there add up.
const STALE_BASELINE_DAYS = 90

// Whole ranch days between two 'YYYY-MM-DD' keys.
function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T12:00:00Z`) - Date.parse(`${fromKey}T12:00:00Z`)) / 86_400_000)
}

const entriesWord = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'entry' : 'entries'}`

function fmtRate(n: number): string {
  return n >= 10 ? Math.round(n).toLocaleString() : n.toFixed(1)
}

// `heading` (views2, commit 5): inside the ledger tab strip the tab is the
// label, so the card's own eyebrow is dropped; anywhere else it keeps it.
export default async function HayInventoryCard({ heading = true }: { heading?: boolean } = {}) {
  const supabase = await createClient()
  // Block 9: the read runs back to the last counted baseline, not to January 1
  // — a winter's feeding does not reset at midnight on New Year's Eve. The
  // ranch year is only the fallback for a ranch that has never counted.
  const [{ entries, feeding, summary, usual }, turnoutState] = await Promise.all([
    getHayLedger(supabase, { sinceWithoutBaseline: ranchYearStart() }),
    getTurnout(supabase),
  ])
  // Block 66: a ranch with nothing on the hay record can still set its usual feeding here.
  const usualSection = (
    <div className="mt-4 border-t border-forest-green/10 pt-4" id="usual" data-audit="usual-section">
      <p className="font-dm-sans text-[17px] font-semibold text-ink">Usual feeding</p>
      {usual.live.length > 0 && (
        <ul className="mt-1 divide-y divide-forest-green/10">
          {usual.live.map(u => <UsualLine key={u.key} usual={{ lotId: u.lotId, label: u.label, bales: u.bales, every: u.every }} title={usualTitle(u)} words={usualWords(u)} />)}
        </ul>
      )}
      <div className="mt-2"><NewUsualButton label={usual.live.length > 0 ? 'New usual feeding' : 'Set a usual feeding'} /></div>
    </div>
  )
  if (entries.length === 0) return <LedgerPanel tab="hay" empty={false}><Card shadow="none" className="px-5 py-4" data-audit="hay-usual-only">{usualSection}</Card></LedgerPanel>

  const { stacked, fed, burnRate, onHand, runOut, range } = summary

  const stats: { value: string; label: string; sub?: string }[] = []
  // 6C: on hand is explained by ONE complete equation — counted + added − fed —
  // the same words the receipt after a feeding uses (lib/hay/explain), ranch-scoped.
  let equation: { line: string; note: string | null } | null = null
  // Block 66 (ruling 2c): with the usual in the number, three lines in the open — the count and its day, recorded since, by the usual since.
  let three: string[] | null = null
  const ask = onHand ? usualAsk(usual, onHand.bales) : null
  if (onHand) {
    const b = onHand.baseline
    const age = daysBetween(b.asOf, todayKey())
    const x = explainOnHand(onHand)
    const stale = age > STALE_BASELINE_DAYS ? `counted ${age} days ago` : null
    equation = { line: onHand.about ? x.equation : `${x.equation}, ${x.scope}.`, note: x.shortfall ? `${x.shortfall[0].toUpperCase()}${x.shortfall.slice(1)}.` : stale }
    if (onHand.about || usual.live.length > 0) three = [
      `${b.bales.toLocaleString()} counted ${ranchDay(b.asOf)}`,
      `${onHand.fedSince.bales.toLocaleString()} recorded since`,
      `${onHand.byUsual.bales.toLocaleString()} by the usual since`,
    ]
    stats.push({
      value: onHand.bales.toLocaleString(),
      label: onHand.bales === 1 ? 'bale on hand' : 'bales on hand',
      sub: three ? undefined : `across the ranch · since your ${ranchDay(b.asOf)} count`,
    })
  }
  // Block 11 (11.11): ON HAND LEADS ALONE. Stacked and fed are season totals —
  // true, provenanced, and not what a man checks in the morning. Three numbers
  // across the top of the card meant the one that decides whether he buys hay
  // competed with two that do not change from one day to the next. They keep
  // every digit of their provenance, one tap away under Details.
  const season: string[] = []
  if (stacked) season.push(`${stacked.bales.toLocaleString()} stacked from ${entriesWord(stacked.entries)}`)
  if (fed) season.push(`${fed.bales.toLocaleString()} fed · ${entriesWord(fed.entries)} · ${plural(fed.days, 'day')}`)
  if (stats.length === 0 && season.length === 0 && !burnRate) return <LedgerPanel tab="hay" empty />

  let rateLine: string | null = null
  if (runOut.date) {
    const b = runOut.basis
    const u = b.byUsual ? usualRateWords(b) : null
    rateLine = u
      ? u.alone ? `Runs out around ${ranchDay(runOut.date)} at the usual, ${fmtRate(b.balesPerDay)} bales/day.` : `Runs out around ${ranchDay(runOut.date)} at ${fmtRate(b.balesPerDay)} bales/day: ${u.words}.`
      : `Runs out around ${ranchDay(runOut.date)} at ${fmtRate(b.balesPerDay)} bales/day over the last ${b.windowDays} days (fed on ${b.daysWithEntries} of ${b.windowDays}).`
  } else {
    // Block 58: no date to give → the one line, never a bare rate to divide by.
    rateLine = howLongWithheld(runOut)
  }

  return (
    <LedgerPanel tab="hay" empty={false}>
    <Card shadow="none" className="px-5 py-4">
      {heading && (
        <p className={EYEBROW}>
          Hay on hand
        </p>
      )}
      {stats.length > 0 && (
        <div className={`${heading ? 'mt-3 ' : ''}grid gap-4 ${stats.length === 3 ? 'grid-cols-3' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {stats.map(s => (
            <div key={s.label}>
              {/* Block 37: on hand IS the control — tap the number, type the count, Done. */}
              {onHand && s.label.endsWith('on hand')
                ? <p className="type-main-number text-ink" data-audit="hay-on-hand-number" data-about={onHand.about ? 'true' : 'false'}>{onHand.about && <span className="font-dm-sans text-[20px] font-medium">about </span>}<HayOnHandTap bales={onHand.bales} className="type-main-number text-ink" /></p>
                : <p className="type-main-number text-ink">{s.value}</p>}
              <p className="mt-1.5 font-dm-sans text-[16px] text-ink">{s.label}</p>
              {s.sub && <p className="font-dm-sans text-[14px] text-ink">{s.sub}</p>}
            </div>
          ))}
        </div>
      )}
      {three && (
        <ul className="mt-2 font-dm-sans text-[16px] text-ink" data-audit="hay-three">
          {three.map(l => <li key={l} className="py-0.5">{l}</li>)}
        </ul>
      )}
      {/* Block 66 (ruling 2b): a usual nobody has answered — the number says the day it stopped, and asks. */}
      {ask && <div className="mt-3" data-audit="hay-usual-ask"><UsualAsk line={ask.line} kind={ask.kind} usuals={ask.usuals.map(u => ({ lotId: u.lotId, label: u.label, bales: u.bales, every: u.every }))} /></div>}
      {/* Block 9 — the runway gets an end. Above Details deliberately: this is
          the answer a man opens the app for in November, and the arithmetic
          behind the balance is what moves one tap away, not the decision. */}
      <HayToTurnout
        plan={planToTurnout({ turnout: turnoutState.upcoming?.date ?? null, onHand, feeding, usual })}
        turnout={{ ...turnoutState, suggested: suggestedTurnout(turnoutState.last) }}
      />
      {usualSection}
      {/* Block 7.7 — one dominant number and the date it was counted stay in
          the open; the arithmetic behind it moves one tap away. The equation is
          the honest provenance of the number and is never removed — but a
          rancher glancing at Today wants "265 bales, counted Aug 10", not a
          sentence of bookkeeping every morning. */}
      {(equation || rateLine || range || season.length > 0) && (
        <Disclosure
          title="Details"
          audit="hay-details"
          className="mt-3"
          summary={undefined}
        >
          {equation && (
            <p className="font-dm-sans text-[16px] text-ink" data-audit="hay-equation"><span data-audit="hay-equation-line">{equation.line}</span>{equation.note ? ` ${equation.note}` : ''}</p>
          )}
          {season.length > 0 && (
            <p className="mt-3 font-dm-sans text-[16px] text-ink" data-audit="hay-season">{season.join(' · ')}</p>
          )}
          {rateLine && (
            <p className="mt-3 font-dm-sans text-[16px] text-ink" data-audit="hay-run-out">{rateLine}</p>
          )}
          {/* Block 37: the lines behind the number, held like any row (Fix · Delete). Records deeper. */}
          {entries.length > 0 && (
            <ul className="mt-3 divide-y divide-forest-green/10" data-audit="hay-lines">
              {[...entries].sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, 5).map(e => (
                <ActivityRowItem key={e.id} id={e.id} line={e.type === 'hay_fed' ? `Fed ${plural(e.bales, 'bale')}` : e.type === 'bales_stacked' ? `Stacked ${plural(e.bales, 'bale')}` : `Counted ${e.bales.toLocaleString()} bales on hand`} when={`${fmtDay(e.ts)} ${fmtTime(e.ts)}`} marker={null} chain={[]} audit="hay-line" rowClass="py-2" />
              ))}
            </ul>
          )}
          {range && (
            <p className="mt-3 font-dm-sans text-[14px] text-ink">
              {/* Block 9: the window is the count, not the calendar — so the card
                  says which window every figure above was added up over. Without
                  a count there is no anchor and the first line read is the start. */}
              {onHand
                ? `Since your ${ranchDay(onHand.baseline.asOf)} count`
                : `Since ${fmtDay(range.from)}`}
            </p>
          )}
        </Disclosure>
      )}
    </Card>
    </LedgerPanel>
  )
}
