'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { STATE_LABEL, enqueue, newEventId, useOutbox } from '@/lib/outbox'
import { isSignInRequired } from '@/lib/sign-in-sheet'
import { todayKey } from '@/lib/jobs/format'
import { EVERY_WORDS } from '@/lib/hay/usual'
import { FULL, balesWord } from '@/app/dashboard/components/UsualSheet'
import { clearKept, dropSave, getKept, keptNumber, saveWaiting, setCarryRows } from '@/lib/runout-kept'

// ─── The numbers arrive on a ranch (Block 67) ─────────────────────────────────
// Mounted on /runout for a signed-in person on a ranch. It does something in
// exactly one case: "Save this to my ranch" was tapped in this visit AND the
// setup form stamped this very ranch as the one it just made AND the ranch
// holds no hay count and no usual. Then, once, through the doors the hay page
// already uses and no new one:
//   a hay count of N bales, today            → the outbox → /api/log
//   a usual of M bales every day, no bunch   → the outbox → /api/ranch/usual
//   the turnout day, if one was given        → POST /api/ranch/turnout, once
// Each row says its own save word. One that cannot send leaves the others
// standing. Anything else — a ranch that was already there, an invitation, a
// ranch with hay on record — writes nothing and says so once. Either way the
// kept numbers are cleared from the phone.

const HAY_PAGE = '/ranch/hay'
export const REFUSED = 'Your ranch already has a hay record. Nothing was changed.'
const monthDay = (key: string) => new Date(`${key}T12:00:00-06:00`).toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'short', day: 'numeric' })

type TurnoutRow = { day: string; state: 'sending' | 'sent' | 'failed'; reason?: string }
type Carry =
  | { kind: 'refused' }
  /** The ranch could not be read yet, so nothing has been written and the numbers are still kept. */
  | { kind: 'waiting'; onHand: number; perDay: number; turnoutDay: string | null }
  | { kind: 'writing'; onHand: number; perDay: number; countId: string | null; usualId: string | null; full: boolean; turnout: TurnoutRow | null }

let carry: Carry | null = null
let started = false
const listeners = new Set<() => void>()
const set = (c: Carry) => { carry = c; setCarryRows(c.kind !== 'refused'); for (const l of listeners) l() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

async function start(ranchId: string): Promise<void> {
  if (started) return
  started = true
  const k = getKept()
  if (k.save == null) return
  const onHand = keptNumber(k.onHand), perDay = keptNumber(k.perDay)
  // A Save tap from an earlier visit, or numbers that no longer make an answer: the numbers stay on the page, nothing is carried.
  if (!saveWaiting(k) || onHand == null || perDay == null) { dropSave(); return }
  // Not the ranch the setup form made in this visit: he signed in to one that already exists, or came by an invitation.
  if (k.ranch !== ranchId) { clearKept(); set({ kind: 'refused' }); return }

  const today = todayKey()
  const turnoutDay = k.turnout && k.turnout > today ? k.turnout : null
  let ctx: { usuals?: unknown[]; lastCount?: string | null }
  try {
    const res = await fetch('/api/ranch/usual', { cache: 'no-store' })
    if (!res.ok) throw new Error(String(res.status))
    ctx = await res.json()
  } catch {
    // No answer from the ranch: write nothing blind. Try once more when the signal is back.
    set({ kind: 'waiting', onHand, perDay, turnoutDay })
    started = false
    window.addEventListener('online', () => { void start(ranchId) }, { once: true })
    return
  }
  if ((ctx.usuals ?? []).length > 0 || ctx.lastCount) { clearKept(); set({ kind: 'refused' }); return }

  // Used once: the numbers leave the phone's keeping before the first write, so a reload can never write them twice.
  clearKept()
  let countId: string | null = null, usualId: string | null = null, full = false
  try {
    const id = newEventId()
    enqueue({ id, type: 'hay_inventory', bales: onHand, as_of: today, place_id: null }, `Counted ${balesWord(onHand)}`)
    countId = id
  } catch (e) { if (!isSignInRequired(e)) full = true }
  try {
    const id = newEventId()
    enqueue({ id, action: 'set', herd_lot_id: null, bales: perDay, every: 1, from: today }, `The usual: ${balesWord(perDay)}, ${EVERY_WORDS[1]}`, 0, { endpoint: '/api/ranch/usual', link: { href: HAY_PAGE, label: 'Open usual feeding' } })
    usualId = id
  } catch (e) { if (!isSignInRequired(e)) full = true }
  const base = { kind: 'writing' as const, onHand, perDay, countId, usualId, full }
  if (!turnoutDay) { set({ ...base, turnout: null }); return }

  set({ ...base, turnout: { day: turnoutDay, state: 'sending' } })
  try {
    const res = await fetch('/api/ranch/turnout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ date: turnoutDay }) })
    const body = await res.json().catch(() => null) as { error?: string } | null
    set({ ...base, turnout: res.ok ? { day: turnoutDay, state: 'sent' } : { day: turnoutDay, state: 'failed', reason: body?.error } })
  } catch {
    set({ ...base, turnout: { day: turnoutDay, state: 'failed' } })
  }
}

const ROW = 'flex min-h-[48px] items-center justify-between gap-3 font-dm-sans text-[17px] text-ink'
const WORD = 'shrink-0 font-semibold'

export default function RunoutCarry({ ranchId }: { ranchId: string }) {
  const c = useSyncExternalStore(subscribe, () => carry, () => null)
  const outbox = useOutbox()
  useEffect(() => { void start(ranchId) }, [ranchId])

  const count = c?.kind === 'writing' && c.countId ? outbox.find(i => i.id === c.countId) ?? null : null
  const usual = c?.kind === 'writing' && c.usualId ? outbox.find(i => i.id === c.usualId) ?? null : null
  const landed = c?.kind === 'writing' && count?.state === 'synced' && usual?.state === 'synced' && (!c.turnout || c.turnout.state === 'sent')
  // Everything is on the ranch: the hay page is where the same run-out date shows. A full load, so it reads what just landed.
  useEffect(() => { if (landed) window.location.replace(HAY_PAGE) }, [landed])

  if (!c) return null
  if (c.kind === 'refused') return <p role="status" className="font-dm-sans text-[17px] font-semibold text-ink" data-audit="runout-refused">{REFUSED}</p>

  const waiting = c.kind === 'waiting'
  const turnout = waiting ? (c.turnoutDay ? { day: c.turnoutDay, state: 'sending' as const, reason: undefined } : null) : c.turnout
  const rows: { kind: string; label: string; word: string; reason?: string }[] = [
    { kind: 'count', label: `Counted ${balesWord(c.onHand)}`, word: waiting ? STATE_LABEL.queued : count ? STATE_LABEL[count.state] : '', reason: count?.state === 'failed' ? count.lastError : undefined },
    { kind: 'usual', label: `The usual: ${balesWord(c.perDay)}, ${EVERY_WORDS[1]}`, word: waiting ? STATE_LABEL.queued : usual ? STATE_LABEL[usual.state] : '', reason: usual?.state === 'failed' ? usual.lastError : undefined },
    ...(turnout ? [{ kind: 'turnout', label: `Turnout ${monthDay(turnout.day)}`, word: waiting ? STATE_LABEL.queued : turnout.state === 'sent' ? STATE_LABEL.synced : turnout.state === 'failed' ? STATE_LABEL.failed : '', reason: turnout.reason }] : []),
  ]
  return (
    <div role="status" data-audit="runout-carry" data-landed={landed ? 'true' : 'false'}>
      <ul className="divide-y divide-forest-green/10">
        {rows.map(r => (
          <li key={r.kind} data-audit="runout-carry-row" data-kind={r.kind}>
            <div className={ROW}><span>{r.label}</span><span className={WORD} data-audit="save-word">{r.word}</span></div>
            {r.reason && <p className="pb-2 font-dm-sans text-[16px] text-rust" data-audit="runout-carry-reason">{r.reason}</p>}
          </li>
        ))}
      </ul>
      {c.kind === 'writing' && c.full && <p className="py-2 font-dm-sans text-[16px] text-rust" data-audit="runout-carry-full">{FULL}</p>}
      <a href={HAY_PAGE} className="inline-flex min-h-[48px] items-center font-dm-sans text-[17px] font-semibold text-forest-green underline underline-offset-2" data-audit="runout-carry-open">Open the hay page</a>
    </div>
  )
}
