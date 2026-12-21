'use client'

import { Card } from '@/app/components/ui/Card'
import { useOutbox } from '@/lib/outbox'
import { calvingRowWords, heldHeads, JOIN_ACTION_WORDS } from '@/lib/cattle/join'
import { openLogIt } from './LogIt'

// Block 72: Today's calving rows — "Heavies · 400 left" and Pair out. What is
// left counts the pair-outs this phone is still holding, so it reads right with
// no signal.
export default function CalvingRows({ rows, asOf }: { rows: { lotId: string; name: string; left: number }[]; asOf: string }) {
  const held = heldHeads(useOutbox(), i => !!i.ingestedAt && i.ingestedAt > asOf)
  return (
    <Card shadow="soft" className="p-4 sm:p-5" data-audit="calving-card">
      <div className="divide-y divide-forest-green/10">
        {rows.map(r => (
          <div key={r.lotId} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0" data-audit="calving-row" data-lot={r.lotId}>
            <p className="min-w-0 font-dm-sans text-[17px] font-semibold leading-snug text-ink" data-audit="calving-row-words">{calvingRowWords(r.name, Math.max(0, r.left + (held.get(r.lotId) ?? 0)))}</p>
            <button type="button" onClick={() => openLogIt({ type: 'join', lot: r.lotId })}
              className="min-h-[56px] shrink-0 whitespace-nowrap rounded-lg bg-forest-green px-4 font-dm-sans text-[17px] font-semibold text-white hover:bg-forest-green/90" data-audit="calving-pair-out">
              {JOIN_ACTION_WORDS.pair_out}
            </button>
          </div>
        ))}
      </div>
    </Card>
  )
}
