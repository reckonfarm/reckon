'use client'

import { useEffect, useState } from 'react'
import BottomSheet from '@/app/components/BottomSheet'
import Counter from '@/app/components/ui/Counter'
import { enqueue, newEventId, type OutboxItem } from '@/lib/outbox'
import { isSignInRequired } from '@/lib/sign-in-sheet'
import { EVERY_WORDS, type Every } from '@/lib/hay/usual'

// ─── The usual's one form, and the offer on a feeding's receipt (Block 66) ────
// Kept apart from the rows (UsualFeeding.tsx) so the save strip can offer
// "Make this the usual" without importing the things that import the strip.
// Everything saves through the phone's outbox to the usual's own route, so it
// works with no signal and says the same four words as any other record.

export const FULL = 'This phone is full, so nothing was saved. Free some space on the phone, then try again.'
const USUAL_LINK = { href: '/ranch/hay', label: 'Open usual feeding' }
export const balesWord = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'bale' : 'bales'}`

/** Keep one thing about a usual: through the outbox, to the usual's own route. Throws when the phone will not keep it, or nobody is signed in. */
export function keep(body: Record<string, unknown>, label: string): void {
  enqueue({ id: newEventId(), ...body }, label, 0, { endpoint: '/api/ranch/usual', link: USUAL_LINK })
}

// ── The one form ─────────────────────────────────────────────────────────────

interface SheetContext { today: string; lastCount: string | null; lots: { id: string; label: string; detail: string }[]; usuals: { herd_lot_id: string | null; bales: number; every: Every }[] }

export function UsualSheet({ open, onClose, lotId, label = null, bales, every = 1, pick = false }: {
  open: boolean
  onClose: () => void
  /** The bunch this usual is for. Undefined with `pick`: the form asks. */
  lotId?: string | null
  /** The bunch's name when the caller already has it, so the title never waits on the network. */
  label?: string | null
  bales?: number
  every?: Every
  /** Offer the bunch picker (the hay page's "Usual feeding"). */
  pick?: boolean
}) {
  const [ctx, setCtx] = useState<SheetContext | null>(null)
  const [lot, setLot] = useState<string>(lotId ?? '')
  const [n, setN] = useState(bales ? String(bales) : '')
  const [how, setHow] = useState<Every>(every)
  const [from, setFrom] = useState('')
  const [error, setError] = useState<string | null>(null)
  const localToday = () => new Date().toLocaleDateString('en-CA')

  useEffect(() => {
    if (!open) return
    let alive = true
    // The ranch's own day, its last hay count and its bunches. With no signal the form still works: today, and the ranch checks the day when it lands.
    fetch('/api/ranch/usual').then(r => (r.ok ? r.json() : null)).then((j: SheetContext | null) => { if (alive && j) setCtx(j) }).catch(() => {})
    return () => { alive = false }
  }, [open])

  if (!open) return null
  const today = ctx?.today ?? localToday()
  const start = from || today
  const existing = ctx?.usuals.find(u => (u.herd_lot_id ?? '') === lot) ?? null
  const chosen = ctx?.lots.find(l => l.id === lot) ?? null
  const count = Math.floor(Number(n) || 0)
  const name = chosen?.label ?? (lot === (lotId ?? '') ? label : null)
  const who = name ? ` · ${name}` : ''
  const shortDay = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

  const save = (stop: boolean) => {
    setError(null)
    if (!stop && count < 1) { setError('Say how many bales first.'); return }
    if (ctx?.lastCount && start < ctx.lastCount) { setError(`Your hay was counted ${shortDay(ctx.lastCount)}. Pick ${shortDay(ctx.lastCount)} or later.`); return }
    if (start > today) { setError('The usual starts today or earlier.'); return }
    try {
      if (stop) keep({ action: 'stop', herd_lot_id: lot || null, from: start }, `Stopped the usual${who}`)
      else keep({ action: 'set', herd_lot_id: lot || null, bales: count, every: how, from: start }, `The usual: ${balesWord(count)}${who}, ${EVERY_WORDS[how]}`)
      onClose()
    } catch (e) { if (!isSignInRequired(e)) setError(FULL); else onClose() }
  }

  return (
    <BottomSheet open onClose={onClose} label="Usual feeding" z={60} panelAudit="usual-sheet">
      <form className="flex flex-col gap-4" onSubmit={e => { e.preventDefault(); save(false) }}>
        <p className="font-dm-sans text-[20px] font-semibold text-ink" data-audit="usual-sheet-title">Usual feeding{who}</p>
        {pick && (
          <label className="block">
            <span className="font-dm-sans text-[16px] font-medium text-ink">Fed to</span>
            <select value={lot} onChange={e => setLot(e.target.value)} className="mt-1 block min-h-[48px] w-full rounded-lg border border-control-border bg-surface px-3 font-dm-sans text-[17px] text-ink" data-audit="usual-lot">
              <option value="">No bunch</option>
              {(ctx?.lots ?? []).map(l => <option key={l.id} value={l.id}>{l.detail}</option>)}
            </select>
          </label>
        )}
        <Counter label="Bales" unit="bales" value={n} onChange={setN} audit="usual-bales" min={1} max={10000} />
        <div>
          <p className="font-dm-sans text-[16px] font-medium text-ink">How often</p>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup" aria-label="How often">
            {([1, 2, 3] as Every[]).map(k => (
              <button key={k} type="button" role="radio" aria-checked={how === k} onClick={() => setHow(k)} data-audit={`usual-every-${k}`}
                className={`min-h-[48px] rounded-full px-4 font-dm-sans text-[16px] font-semibold ${how === k ? 'bg-forest-green text-white' : 'border border-forest-green/25 text-forest-green'}`}>
                {EVERY_WORDS[k][0].toUpperCase() + EVERY_WORDS[k].slice(1)}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="font-dm-sans text-[16px] font-medium text-ink">Starting when?</span>
          <input type="date" value={start} min={ctx?.lastCount ?? undefined} max={today} onChange={e => setFrom(e.target.value)} data-audit="usual-from"
            className="mt-1 block min-h-[48px] w-full rounded-lg border border-control-border bg-surface px-3 font-dm-sans text-[17px] text-ink" />
        </label>
        {error && <p role="alert" className="font-dm-sans text-[16px] font-medium text-warning" data-audit="usual-error">{error}</p>}
        <button type="submit" className="min-h-[56px] w-full rounded-lg bg-forest-green px-4 font-dm-sans text-[17px] font-semibold text-white" data-audit="usual-save">
          {count >= 1 ? `Make ${balesWord(count)} the usual` : 'Make this the usual'}
        </button>
        {existing && (
          <button type="button" onClick={() => save(true)} className="min-h-[48px] w-full rounded-lg border border-forest-green/25 px-4 font-dm-sans text-[17px] font-semibold text-forest-green" data-audit="usual-stop">
            Stop the usual
          </button>
        )}
      </form>
    </BottomSheet>
  )
}

// ── On a feeding's receipt ───────────────────────────────────────────────────

/** After any feeding: "Make this the usual". After "Changed": "Just today" beside it. Nothing after "Fed" — that WAS the usual. */
export function MakeUsual({ item }: { item: OutboxItem }) {
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState(false)
  const b = item.body
  if (b.type !== 'hay_fed' || b.usual_tap === true || done || typeof b.bales !== 'number') return null
  const btn = 'min-h-[48px] rounded-lg px-4 font-dm-sans text-[16px] font-semibold'
  return (
    <div className="mt-2 flex flex-wrap gap-2" data-audit="make-usual">
      {b.usual_changed === true && <button type="button" onClick={() => setDone(true)} className={`${btn} border border-forest-green/25 text-forest-green`} data-audit="usual-just-today">Just today</button>}
      <button type="button" onClick={() => setOpen(true)} className={`${btn} border border-forest-green/25 text-forest-green`} data-audit="usual-make">Make this the usual</button>
      {open && <UsualSheet open onClose={() => setOpen(false)} lotId={typeof b.herd_lot_id === 'string' ? b.herd_lot_id : null} bales={b.bales} />}
    </div>
  )
}
