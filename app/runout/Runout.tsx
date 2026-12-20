'use client'

import { useState, useSyncExternalStore } from 'react'
import { firstMinute, phoneDay } from '@/lib/hay/first-minute'
import { RUNOUT_KEEP, keptNumber, markSave, setKept, useKept } from '@/lib/runout-kept'

// ─── The calculator (Block 67) ────────────────────────────────────────────────
// Three questions, the phone's number keys, and the answer as soon as the first
// two hold a number — no button. Everything typed is kept on the phone and
// nowhere else; this component makes no request and reports nothing.

const SHARE_URL = 'https://dryline.farm/runout'
const SHARE_WORDS = 'How long will your hay last? Two numbers.'

const ROW = 'flex min-h-[56px] items-center justify-between gap-3 font-dm-sans text-[17px] font-medium text-ink'
const BOX = 'h-[52px] rounded-lg border border-control-border bg-surface px-3 font-dm-sans text-[22px] font-semibold text-ink tabular-nums outline-none focus:border-forest-green'

// The phone's own day; read again when the app comes back to the front, so a page left open overnight is not a day behind.
const onWake = (cb: () => void) => { document.addEventListener('visibilitychange', cb); return () => document.removeEventListener('visibilitychange', cb) }
const dayNow = () => phoneDay()

export default function Runout({ who }: {
  /** 'out' signed out · 'no-ranch' signed in before setup · 'ranch' signed in on a ranch (writes nothing). */
  who: 'out' | 'no-ranch' | 'ranch'
}) {
  const kept = useKept()
  const today = useSyncExternalStore(onWake, dayNow, () => '')
  const [copied, setCopied] = useState(false)
  const answer = today ? firstMinute({ onHand: keptNumber(kept.onHand), perDay: keptNumber(kept.perDay), turnout: kept.turnout || null }, today) : null

  const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max)

  function save() {
    markSave()
    // A full navigation: the installed app drops client navigation, and the numbers ride on the phone, not in the address.
    window.location.assign(who === 'out' ? `/signin?mode=signup&next=${encodeURIComponent(RUNOUT_KEEP)}` : '/setup')
  }

  async function text() {
    // The blank page's link, and only that. It never carries anyone's numbers.
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ text: SHARE_WORDS, url: SHARE_URL }); return } catch (e) {
        if ((e as Error)?.name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(SHARE_URL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch { /* the phone would not copy it; nothing more to do safely */ }
  }

  return (
    <>
      <form className="mt-1" onSubmit={e => e.preventDefault()} data-audit="runout-form">
        <label className={ROW}>
          <span>Bales on hand</span>
          <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" enterKeyHint="next" value={kept.onHand} onChange={e => setKept({ onHand: digits(e.target.value, 6) })} className={`${BOX} w-[124px] text-right`} data-audit="runout-on-hand" />
        </label>
        <label className={ROW}>
          <span>Bales fed a day</span>
          <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" enterKeyHint="done" value={kept.perDay} onChange={e => setKept({ perDay: digits(e.target.value, 5) })} className={`${BOX} w-[124px] text-right`} data-audit="runout-per-day" />
        </label>
        <label className={ROW}>
          <span>Turnout day <span className="font-normal text-secondary-ink">(optional)</span></span>
          <input type="date" min={today || undefined} value={kept.turnout} onChange={e => setKept({ turnout: e.target.value })} className={`${BOX} w-[156px] text-[17px]`} data-audit="runout-turnout" />
        </label>
      </form>

      <div aria-live="polite" data-audit="runout-answer" data-day={today} data-date={answer?.date ?? ''}>
        {answer && (
          <>
            <p className="mt-2 font-fraunces text-[30px] font-semibold leading-[1.12] text-ink" data-audit="runout-line">{answer.line}</p>
            {answer.turnoutLine && <p className="mt-2 font-dm-sans text-[17px] font-semibold text-ink" data-audit="runout-turnout-line">{answer.turnoutLine}</p>}
            <p className="mt-2 font-dm-sans text-[16px] text-secondary-ink" data-audit="runout-quiet">{answer.quiet}</p>
          </>
        )}
      </div>

      {answer && (
        <div className="mt-4 flex flex-col gap-3 pb-6" data-audit="runout-actions">
          {who !== 'ranch' && (
            <button type="button" onClick={save} className="min-h-[56px] w-full rounded-lg bg-forest-green px-4 font-dm-sans text-[17px] font-semibold text-cream" data-audit="runout-save">
              Save this to my ranch
            </button>
          )}
          <button type="button" onClick={text} className="min-h-[56px] w-full rounded-lg border border-control-border bg-surface px-4 font-dm-sans text-[17px] font-semibold text-forest-green" data-audit="runout-text">
            {copied ? 'Link copied' : 'Text this to a neighbor'}
          </button>
        </div>
      )}
    </>
  )
}
