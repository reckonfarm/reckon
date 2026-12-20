'use client'

import { useState } from 'react'
import Link from 'next/link'
import { cancel, discard, enqueue, getOutbox, newEventId, useOutbox } from '@/lib/outbox'
import { isSignInRequired } from '@/lib/sign-in-sheet'
import { callDelete, offerUndo } from '@/lib/undo'
import type { Every } from '@/lib/hay/usual'
import { openLogIt } from './LogIt'
import SaveStatus from './SaveStatus'
import { FULL, UsualSheet, balesWord, keep } from './UsualSheet'

// ─── The usual, on screen (Block 66) ──────────────────────────────────────────
//   UsualRow    Today's row:  7 bales · Heavy cows / The usual / Fed · Changed · Skipped
//   UsualAsk    one line:     Still feeding 7 to Heavy cows?   Still right · Change
//   UsualLine   the hay page: a usual whose line is the control
// The form and the receipt's offer are in UsualSheet.tsx.

const HOLD_MS = 10_000

export interface UsualView {
  lotId: string | null
  /** The bunch's name; null for a usual with no bunch. */
  label: string | null
  /** name · class · head — a bunch is never just a name. Null with no bunch. */
  detail: string | null
  bales: number
  every: Every
  /** The bunch's place, so "Fed" records where the feed sheet would. */
  placeId: string | null
  /** Today: someone recorded this bunch as skipped. */
  skippedToday: boolean
}

// ── Today's row ──────────────────────────────────────────────────────────────

export function UsualRow({ usual, title, words }: { usual: UsualView; title: string; words: string }) {
  const [madeId, setMadeId] = useState<string | null>(null)
  const [skipped, setSkipped] = useState(usual.skippedToday)
  const [error, setError] = useState<string | null>(null)
  const items = useOutbox()
  const made = madeId ? items.find(i => i.id === madeId) ?? null : null
  const to = usual.label ? ` to ${usual.label}` : ''

  const fed = () => {
    setError(null)
    const id = newEventId()
    try {
      // The usual amount, under this person's name. `usual_tap` is the phone's own note (the ranch ignores it): the receipt does not offer to make the usual the usual.
      enqueue({ id, type: 'hay_fed', bales: usual.bales, herd_lot_id: usual.lotId, place_id: usual.placeId, usual_tap: true }, `Fed ${balesWord(usual.bales)}${to}`, HOLD_MS)
      setMadeId(id)
    } catch (e) { if (!isSignInRequired(e)) setError(FULL) }
  }
  const changed = () => openLogIt({ type: 'hay_fed', n1: String(usual.bales), lot: usual.lotId ?? '', place: usual.placeId ?? undefined, usualChange: true })
  const skip = () => {
    setError(null)
    const id = newEventId()
    const label = `Skipped feeding${usual.label ? ` ${usual.label}` : ''}`
    try {
      enqueue({ id, type: 'feed_skipped', herd_lot_id: usual.lotId, place_id: null }, label)
      setSkipped(true)
      // The strip's Undo, ten seconds: pulled back off the phone if it has not left, taken off the record if it has.
      offerUndo(usual.label ?? balesWord(usual.bales), async () => {
        const del = () => callDelete(`/api/activity/${id}/delete`, { method: 'DELETE' })
        let r: { ok: true } | { ok: false; error: string } | null = cancel(id) ? { ok: true } : null
        // On its way: give the ranch a few seconds to answer, so there is something to take off the record.
        for (let i = 0; !r && i < 20; i++) {
          const it = getOutbox().find(x => x.id === id)
          if (!it || it.state === 'synced') r = await del()
          else if (cancel(id)) r = { ok: true }
          else await new Promise(done => setTimeout(done, 250))
        }
        // Never left (no signal): it comes off the phone, and off the record too if a try got through unheard.
        if (!r) { discard(id); void del().catch(() => {}); r = { ok: true } }
        if (r.ok) setSkipped(false)
        return r
      }, null, { verb: 'Skipped', undoneVerb: 'Not skipped' })
    } catch (e) { if (!isSignInRequired(e)) setError(FULL) }
  }

  const btn = 'min-h-[56px] flex-1 whitespace-nowrap rounded-lg px-2 font-dm-sans text-[17px] font-semibold'
  return (
    <div className="py-3 first:pt-0 last:pb-0" data-audit="usual-row" data-lot={usual.lotId ?? ''} data-skipped={skipped ? 'true' : 'false'}>
      <p className="font-fraunces text-[28px] font-semibold leading-tight text-forest-green sm:text-[32px]" data-audit="usual-title">{title}</p>
      <p className="mt-1 font-dm-sans text-[16px] text-ink" data-audit="usual-words">{skipped ? 'Skipped today' : words}</p>
      {made && made.state !== 'synced' ? (
        <div className="mt-4"><SaveStatus itemId={madeId!} /></div>
      ) : (
        <div className="mt-4 flex gap-2" data-audit="usual-buttons">
          <button type="button" onClick={fed} className={`${btn} bg-forest-green text-white hover:bg-forest-green/90`} data-audit="usual-fed">Fed</button>
          <button type="button" onClick={changed} className={`${btn} border border-forest-green/25 text-forest-green hover:bg-forest-green/5`} data-audit="usual-changed">Changed</button>
          {!skipped && <button type="button" onClick={skip} className={`${btn} border border-forest-green/25 text-forest-green hover:bg-forest-green/5`} data-audit="usual-skipped">Skipped</button>}
        </div>
      )}
      {made && made.state === 'synced' && <div className="mt-3"><SaveStatus itemId={madeId!} /></div>}
      {error && <p role="alert" className="mt-3 font-dm-sans text-[16px] font-medium text-warning">{error}</p>}
    </div>
  )
}

// ── One line that asks ───────────────────────────────────────────────────────

export function UsualAsk({ line, kind, usuals }: { line: string; kind: 'head' | 'stalled' | 'quiet'; usuals: (Pick<UsualView, 'lotId' | 'bales' | 'every'> & { label?: string | null })[] }) {
  const [answered, setAnswered] = useState(false)
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (answered) return null
  const right = () => {
    setError(null)
    try { keep({ action: 'ok', herd_lot_ids: usuals.map(u => u.lotId) }, 'Still right'); setAnswered(true) }
    catch (e) { if (!isSignInRequired(e)) setError(FULL) }
  }
  const btn = 'min-h-[48px] flex-1 whitespace-nowrap rounded-lg px-3 font-dm-sans text-[17px] font-semibold'
  return (
    <div className="py-3 first:pt-0 last:pb-0" data-audit="usual-ask" data-kind={kind}>
      <p className="font-dm-sans text-[17px] font-semibold leading-snug text-ink" data-audit="usual-ask-line">{line}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={right} className={`${btn} bg-forest-green text-white`} data-audit="usual-still-right">Still right</button>
        {usuals.length === 1
          ? <button type="button" onClick={() => setEditing(true)} className={`${btn} border border-forest-green/25 text-forest-green`} data-audit="usual-change">Change</button>
          : <Link href="/ranch/hay#usual" className={`${btn} inline-flex items-center justify-center border border-forest-green/25 text-forest-green`} data-audit="usual-change">Change</Link>}
      </div>
      {error && <p role="alert" className="mt-2 font-dm-sans text-[16px] font-medium text-warning">{error}</p>}
      {editing && <UsualSheet open onClose={() => setEditing(false)} lotId={usuals[0].lotId} label={usuals[0].label} bales={usuals[0].bales} every={usuals[0].every} />}
    </div>
  )
}

// ── The hay page's own control ───────────────────────────────────────────────

/** A usual on the hay page: its line is the control (tap → the form). */
export function UsualLine({ usual, title, words }: { usual: Pick<UsualView, 'lotId' | 'bales' | 'every' | 'label'>; title: string; words: string }) {
  const [open, setOpen] = useState(false)
  return (
    <li data-audit="usual-line" data-lot={usual.lotId ?? ''}>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2 text-left font-dm-sans text-[17px] text-ink">
        <span className="min-w-0"><span className="font-semibold">{title}</span><span className="block text-[15px] text-secondary-ink">{words}</span></span>
        <span className="shrink-0 font-semibold text-brand underline underline-offset-2">Change</span>
      </button>
      {open && <UsualSheet open onClose={() => setOpen(false)} lotId={usual.lotId} label={usual.label} bales={usual.bales} every={usual.every} />}
    </li>
  )
}

/** "Usual feeding" — the one button that sets a new one. */
export function NewUsualButton({ label = 'Usual feeding' }: { label?: string }) {
  const [open, setOpen] = useState(false)
  return (<>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-[48px] items-center rounded-lg border border-control-border bg-surface px-4 font-dm-sans text-[17px] font-semibold text-brand" data-audit="usual-new">{label}</button>
    {open && <UsualSheet open onClose={() => setOpen(false)} pick />}
  </>)
}

