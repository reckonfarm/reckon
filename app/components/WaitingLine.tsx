'use client'

import { LAYER } from '@/lib/layers'
import BottomSheet from '@/app/components/BottomSheet'
import { useState } from 'react'
import { useOutbox, useStorageFull, STATE_LABEL, type OutboxItem } from '@/lib/outbox'
import { useUndoOwnsTheSlot } from '@/lib/undo'
import { openLogIt, draftFromBody } from '@/app/dashboard/components/LogIt'

// ─── "3 waiting for signal" (Block 15, ruling 5) ──────────────────────────────
// If anything is waiting, one line says how many. Tap it to see them. That is
// the whole feature. A refused record shows here, once, with the reason on
// one line and one button: Fix (ruling 2). Nothing here retries, discards or
// sends — the outbox sends on its own; Fix opens the record; the way to throw
// one away is inside Fix, behind the numbers.
/** Block 75: is the line on screen — the Record pill stands above it while it is. */
export function useWaitingLineShowing(): boolean {
  const items = useOutbox()
  const undoShowing = useUndoOwnsTheSlot()
  return !undoShowing && items.some(i => i.state !== 'synced')
}

export default function WaitingLine() {
  const items = useOutbox()
  // Block 21 (ruling 5): a full phone is not a lost signal. It gets its own
  // line, ahead of the count, because what a person does about it is
  // different — free some space, not find a hilltop.
  const full = useStorageFull()
  // Block 23 (ruling 2): this line and an Undo are drawn in the same slot.
  // While ANY Undo is on screen — the strip's, or a receipt's own after a
  // split — it has the slot to itself. The line is back the moment the Undo
  // is gone: what could not be sent is said late, never not at all.
  const undoShowing = useUndoOwnsTheSlot()
  const [open, setOpen] = useState(false)
  const waiting = items.filter(i => i.state !== 'synced')
  if (waiting.length === 0 || (undoShowing && !open)) return null
  const failed = waiting.filter(i => i.state === 'failed')
  const n = waiting.length
  const line = full
    ? `${n} waiting · this phone is full`
    : failed.length === n
    ? `${n} couldn't send`
    : failed.length > 0 ? `${n} waiting · ${failed.length} couldn't send` : `${n} waiting for signal`

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 px-4" style={{ zIndex: LAYER.waitingLine, bottom: 'calc(env(safe-area-inset-bottom, 0px) + 64px)' }} data-audit="waiting-layer">
        <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto mx-auto flex min-h-[48px] w-full max-w-2xl items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 font-dm-sans text-[16px] font-semibold text-amber-900 shadow" data-audit="waiting-line" data-count={n}>
          <span>{line}</span><span aria-hidden>›</span>
        </button>
      </div>
      {open && (
        <BottomSheet open onClose={() => setOpen(false)} label="Waiting to send" maxHeight="80vh" audit="waiting-sheet">
            <p className="font-dm-sans text-[17px] font-semibold text-ink">{line}</p>
            {full && (
              <p className="mt-2 rounded-lg border border-rust/40 bg-rust/5 p-3 font-dm-sans text-[16px] leading-snug text-ink" data-audit="waiting-storage">
                This phone is full, so it cannot keep anything new. Everything below is still here and still goes when there is room. Free some space on the phone — photos or an app you do not use — and it carries on by itself.
              </p>
            )}
            <ul className="mt-3 divide-y divide-rule" data-audit="waiting-list">
              {waiting.slice().reverse().map(item => <WaitingRow key={item.id} item={item} onFix={() => setOpen(false)} />)}
            </ul>
        </BottomSheet>
      )}
    </>
  )
}

function WaitingRow({ item, onFix }: { item: OutboxItem; onFix: () => void }) {
  const draft = item.state === 'failed' ? draftFromBody(item.body, item.id) : null
  return (
    <li className="py-3" data-audit="waiting-row" data-state={item.state} data-id={item.id}>
      <p className="font-dm-sans text-[16px] text-ink">{item.label}</p>
      <p className={`mt-0.5 font-dm-sans text-[15px] font-semibold ${item.state === 'failed' ? 'text-rust' : 'text-amber-900'}`} data-audit="waiting-state" data-save-word>{STATE_LABEL[item.state]}</p>
      {item.state === 'failed' && item.lastError && <p className="mt-0.5 font-dm-sans text-[15px] leading-snug text-ink" data-audit="waiting-reason">{item.lastError}</p>}
      {item.state === 'failed' && (
        draft
          ? <button type="button" onClick={() => { onFix(); openLogIt(draft) }} className="mt-2 min-h-[48px] rounded-lg bg-forest-green px-5 font-dm-sans text-[16px] font-semibold text-cream" data-audit="waiting-fix">Fix</button>
          : <p className="mt-1 font-dm-sans text-[15px] text-secondary-ink" data-audit="waiting-nofix">This one is a place. Open Ranch → Places to record it again.</p>
      )}
    </li>
  )
}
