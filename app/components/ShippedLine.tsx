'use client'

import { useEffect, useRef, useState } from 'react'
import { useSession } from '@/lib/sign-in-sheet'
import { SHIPPED_GOT_IT, SHIPPED_TITLE, dropSeen, keepSeen, readSeen, wroteLine, type ShippedItem } from '@/lib/shipped'

// ─── "You asked for this. It's in." on Today (Block 56C) ─────────────────────
// Shown only to the person who sent the message, one at a time, oldest first.
// It sits in the page, above the feeding rows — never in the floating slot at
// the bottom, which is Undo's — so it cannot cover an Undo and none can cover
// it.
//
// Today never waits on it: the read starts after the page is on screen, and a
// read that fails paints nothing and says nothing. "Got it" takes the line away
// at once; the phone remembers (lib/shipped.ts) and the mark is sent now, or
// the next time the app opens with signal. Closing one does not bring the next
// up at once — that one is for the next open.

async function send(id: number): Promise<'landed' | 'keep'> {
  try {
    const res = await fetch('/api/feedback/shipped', {
      method: 'POST', credentials: 'same-origin', keepalive: true,
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }),
    })
    // Marked, or not there to mark (PK took it back, or it is not this person's): either way it stops waiting.
    return res.ok || res.status === 404 || res.status === 400 ? 'landed' : 'keep'
  } catch { return 'keep' }   // no signal: it waits on the phone
}

let flight: Promise<ShippedItem | null | undefined> | null = null

/** Send what waits, then read. Undefined when the read failed: paint nothing new. One at a time; a second asker shares the first's answer. */
function readNext(): Promise<ShippedItem | null | undefined> {
  flight ??= (async () => {
    try {
      for (const id of readSeen()) if (await send(id) === 'landed') dropSeen(id)
      const res = await fetch('/api/feedback/shipped', { credentials: 'same-origin', cache: 'no-store' })
      if (!res.ok) return undefined
      const json = await res.json().catch(() => null) as { ok?: boolean; items?: ShippedItem[] } | null
      if (!json?.ok || !Array.isArray(json.items)) return undefined
      const waiting = readSeen()
      return json.items.find(i => i && typeof i.id === 'number' && typeof i.note === 'string' && !waiting.includes(i.id)) ?? null
    } catch { return undefined } finally { flight = null }
  })()
  return flight
}

export default function ShippedLine() {
  const session = useSession()
  const [item, setItem] = useState<ShippedItem | null>(null)
  const closed = useRef(false)   // "Got it" was tapped on this open: nothing more until the next one

  useEffect(() => {
    if (session !== 'in') return
    let live = true
    const open = () => { void readNext().then(next => { if (live && next !== undefined && !closed.current) setItem(next) }) }
    open()
    // A home-screen app can stay alive for days: coming back to the front is an open too.
    let away = false
    const front = () => {
      if (document.visibilityState === 'hidden') { away = true; return }
      if (away) { away = false; closed.current = false; open() }
    }
    document.addEventListener('visibilitychange', front)
    return () => { live = false; document.removeEventListener('visibilitychange', front) }
  }, [session])

  if (session !== 'in' || !item) return null
  const wrote = wroteLine(item.wrote)
  const gotIt = () => {
    closed.current = true
    keepSeen(item.id)
    setItem(null)
    void send(item.id).then(r => { if (r === 'landed') dropSeen(item.id) })
  }
  return (
    <section aria-label="From PK" className="border-l-4 border-forest-green pl-3" data-audit="shipped-line" data-id={item.id}>
      <p className="font-dm-sans text-[17px] font-semibold leading-snug text-ink" data-audit="shipped-title">{SHIPPED_TITLE}</p>
      <p className="break-words font-dm-sans text-[17px] leading-snug text-ink" data-audit="shipped-note">{item.note}</p>
      {wrote && <p className="break-words font-dm-sans text-[16px] leading-snug text-secondary-ink" data-audit="shipped-wrote">{wrote}</p>}
      <button type="button" onClick={gotIt} className="mt-1 min-h-[48px] rounded-lg bg-forest-green px-5 font-dm-sans text-[16px] font-semibold text-cream" data-audit="shipped-got-it">{SHIPPED_GOT_IT}</button>
    </section>
  )
}
