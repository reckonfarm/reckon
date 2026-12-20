'use client'

import { useSyncExternalStore } from 'react'

// ─── The first minute's numbers, kept on the phone (Block 67) ─────────────────
// Signed out, the three numbers a person types on /runout live HERE and
// nowhere else: not in the address, not in any request, not in analytics.
// "Save this to my ranch" marks them to be carried (`save`, the moment of the
// tap) and they ride through sign-up on the phone. The setup form stamps the
// ranch it just made (`ranch`); /runout writes them to that ranch once and
// clears them. Anything else — signing in to a ranch that already exists, an
// invitation — writes nothing.
//
// Not in PRIVATE_KEYS on purpose: these are typed before there is an account,
// and must survive the sign-in that follows. They are cleared the moment they
// are used or refused.

export const RUNOUT_KEY = 'dryline_runout_v1'
export const RUNOUT_PATH = '/runout'
/** Where sign-up returns to when the numbers are riding along. The flag is not a number. */
export const RUNOUT_KEEP = '/runout?keep=1'
/** "This same visit": how long after the Save tap the numbers may still be written. Claude's number, PK's to move. */
export const SAME_VISIT_MS = 60 * 60 * 1000

export interface Kept {
  onHand: string
  perDay: string
  turnout: string
  /** ms — when "Save this to my ranch" was tapped. */
  save?: number
  /** The ranch the setup form made in this visit. */
  ranch?: string
}

const EMPTY: Kept = { onHand: '', perDay: '', turnout: '' }
let cache: Kept | null = null
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }

function read(): Kept {
  if (cache) return cache
  try {
    const p = JSON.parse(localStorage.getItem(RUNOUT_KEY) ?? 'null') as Partial<Kept> | null
    cache = p && typeof p === 'object'
      ? {
          onHand: typeof p.onHand === 'string' ? p.onHand : '',
          perDay: typeof p.perDay === 'string' ? p.perDay : '',
          turnout: typeof p.turnout === 'string' ? p.turnout : '',
          ...(typeof p.save === 'number' ? { save: p.save } : {}),
          ...(typeof p.ranch === 'string' ? { ranch: p.ranch } : {}),
        }
      : EMPTY
  } catch { cache = EMPTY }
  return cache
}

function write(next: Kept): void {
  cache = next
  try {
    if (!next.onHand && !next.perDay && !next.turnout) localStorage.removeItem(RUNOUT_KEY)
    else localStorage.setItem(RUNOUT_KEY, JSON.stringify(next))
  } catch { /* a phone that will not keep them still shows them while the page is open */ }
  emit()
}

export const getKept = (): Kept => read()
export function setKept(patch: Partial<Pick<Kept, 'onHand' | 'perDay' | 'turnout'>>): void { write({ ...read(), ...patch }) }
export function clearKept(): void { write(EMPTY) }

/** "Save this to my ranch" was tapped: the numbers ride through sign-up. */
export function markSave(): void { write({ ...read(), save: Date.now(), ranch: undefined }) }
/** The Save tap is spent or too old; the numbers stay on the page. */
export function dropSave(): void { const { onHand, perDay, turnout } = read(); write({ onHand, perDay, turnout }) }
/** True while a Save tap from this visit is waiting on a ranch. */
export function saveWaiting(k: Kept = read()): boolean { return typeof k.save === 'number' && Date.now() - k.save <= SAME_VISIT_MS && Date.now() >= k.save }
/** The setup form made this ranch just now, in the visit the numbers were typed in. */
export function stampRanch(ranchId: string): void { if (saveWaiting()) write({ ...read(), ranch: ranchId }) }

/** The whole numbers behind what was typed; null for a blank, a zero or anything else. */
export function keptNumber(v: string): number | null {
  if (!/^\d{1,6}$/.test(v.trim())) return null
  const n = Number(v.trim())
  return n >= 1 ? n : null
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  const onStorage = (e: StorageEvent) => { if (e.key === RUNOUT_KEY) { cache = null; l() } }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(l); window.removeEventListener('storage', onStorage) }
}

// The carry's three rows are on screen (app/runout/RunoutCarry). Display only: the ordinary receipt strip
// stands down while they are, so three writes are not said twice. Nothing about sending reads this.
let carryRows = false
const carryListeners = new Set<() => void>()
export function setCarryRows(on: boolean): void { if (carryRows !== on) { carryRows = on; for (const l of carryListeners) l() } }
export function useCarryRows(): boolean {
  return useSyncExternalStore(l => { carryListeners.add(l); return () => { carryListeners.delete(l) } }, () => carryRows, () => false)
}

export function useKept(): Kept { return useSyncExternalStore(subscribe, read, () => EMPTY) }
