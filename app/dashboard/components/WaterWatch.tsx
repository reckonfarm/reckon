import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { Card } from '@/app/components/ui/Card'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import { getWaterNotOk } from '@/lib/water'
import { WATER_WORDS } from '@/lib/manual-log'
import { fmtDay, fmtTime, dayKey, todayKey } from '@/lib/jobs/format'

// ─── Water that is not OK, on Today (Block 60, ruling 2) ─────────────────────
// Low, Dry and Frozen, by place, with who said so and when — for the whole
// ranch, until someone records OK there. Each line opens its entry. A ranch
// whose water is all OK has no card at all, and it holds no space.

function when(iso: string): string {
  const day = dayKey(iso), t = fmtTime(iso)
  if (day === todayKey()) return `today ${t}`
  if (day === dayKey(Date.now() - 86_400_000)) return `yesterday ${t}`
  return `${fmtDay(iso).replace(/,\s*\d{4}$/, '')} ${t}`
}

export default async function WaterWatch({ supabase, userId }: { supabase: SupabaseClient; userId: string }) {
  const water = await getWaterNotOk(supabase, userId)
  if (water.length === 0) return null
  return (
    <Card shadow="none" className="border-rust/40 px-4 py-3" data-audit="water-watch" data-count={water.length}>
      <h2 className={EYEBROW}>Water</h2>
      <ul className="divide-y divide-forest-green/10">
        {water.map(w => (
          <li key={w.placeId}>
            <Link href={`/ranch/activity/${w.eventId}`} className="block min-h-[48px] py-2" data-audit="water-row" data-place={w.placeId} data-state={w.state} data-entry={w.eventId}>
              <span className="block font-dm-sans text-[17px] font-semibold leading-snug text-ink">
                {w.placeName} · <span className="text-rust" data-audit="water-state">{WATER_WORDS[w.state]}</span>
              </span>
              <span className="block font-dm-sans text-[16px] text-secondary-ink" data-audit="water-who">{w.who} · {when(w.ts)}{w.note ? ` · ${w.note}` : ''}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
