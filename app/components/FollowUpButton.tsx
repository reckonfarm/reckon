'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { forgetSynced, settleFollowUp, type FollowUp } from '@/lib/outbox'
import { LOGIT_OPEN_EVENT } from '@/lib/logit-open'
import type { Lot } from '@/lib/herd'
import { warning } from '@/lib/brand-colors'

// ─── A count that is not what the bunch held (Block 14, Block 68) ─────────────
// A count never silently changes a bunch's head count. When it comes up short
// or over, the receipt says so, shows the last few counts, and offers the
// three things a person does next, in this order:
//
//   Count again          the sheet, on the same bunch. Both counts stay on the
//                        record; neither is deleted or corrected by the other.
//   Change bunch to 212  the bunch's head count set to the count — through the
//                        same PATCH the bunch form uses, so it writes a
//                        head_count_set row like any edit. Unchanged since 14.
//   Leave it at 215      closes the receipt. The count stays on the record as
//                        a count that came up short.
//
// Any one of them settles it: the choices show once.
// `held` rides the server's follow_up beside the fields the outbox names; it is
// what the bunch held when the count landed.
export default function FollowUpButton({ itemId, eventId, followUp }: { itemId: string; eventId?: string; followUp: FollowUp & { held?: number } }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (followUp.done && !done) return null

  async function take() {
    setBusy(true); setError(null)
    try {
      const res = await fetch('/api/herd/lots')
      const j = await res.json().catch(() => ({})) as { lots?: Lot[] }
      const lot = (j.lots ?? []).find(l => l.id === followUp.lot_id)
      if (!lot) { setError('That bunch is not on the list any more.'); return }
      const put = await fetch(`/api/herd/lots/${lot.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...lot, head_count: followUp.head, expected_updated_at: lot.updated_at }),
      })
      const pj = await put.json().catch(() => ({})) as { error?: string }
      if (!put.ok) { setError(pj.error ?? 'The bunch could not be changed just now.'); return }
      settleFollowUp(itemId)
      setDone(`Bunch changed to ${followUp.head.toLocaleString('en-US')}.`)
      router.refresh()
    } catch { setError('No signal — nothing changed.') }
    finally { setBusy(false) }
  }

  function again() {
    settleFollowUp(itemId)
    try { window.dispatchEvent(new CustomEvent(LOGIT_OPEN_EVENT, { detail: { type: 'cattle_counted', lot: followUp.lot_id } })) } catch { /* no window */ }
  }

  function leave() {
    settleFollowUp(itemId)
    forgetSynced(eventId ?? itemId)   // the receipt has said its piece; the count itself is on the ranch's record
  }

  if (done) return <p className="mt-2 font-dm-sans text-[16px] font-semibold text-forest-green" data-audit="follow-up-done">{done}</p>
  const btn = 'min-h-[48px] rounded-lg border border-forest-green/40 bg-surface px-4 font-dm-sans text-[16px] font-semibold text-forest-green disabled:opacity-50'
  return (
    <div className="mt-2" data-audit="follow-up" data-kind={followUp.kind}>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={again} className={btn} data-audit="follow-up-again">Count again</button>
        <button type="button" disabled={busy} onClick={() => void take()} className={btn} data-audit="follow-up-take">
          {busy ? 'Changing…' : `Change bunch to ${followUp.head.toLocaleString('en-US')}`}
        </button>
        <button type="button" disabled={busy} onClick={leave} className={btn} data-audit="follow-up-leave">
          {followUp.held == null ? 'Leave it' : `Leave it at ${followUp.held.toLocaleString('en-US')}`}
        </button>
      </div>
      {error && <p role="alert" className="mt-1 font-dm-sans text-[15px] font-semibold" style={{ color: warning }} data-audit="follow-up-error">{error}</p>}
    </div>
  )
}
