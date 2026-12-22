'use client'

import { useEffect, useSyncExternalStore } from 'react'

// ─── The page behind a sheet (Block 75) ───────────────────────────────────────
// Two facts anything that takes the screen needs, in one place.

// The page behind does not scroll. Counted, not toggled: a sheet over the
// full-screen map closes and the map still holds the page still.
let holders = 0
let before = ''
export function usePageHeldStill(on: boolean): void {
  useEffect(() => {
    if (!on) return
    if (holders++ === 0) { before = document.body.style.overflow; document.body.style.overflow = 'hidden' }
    return () => { if (--holders === 0) document.body.style.overflow = before }
  }, [on])
}

// How much of the bottom of the screen the keyboard has. The phone shrinks the
// VISUAL viewport and leaves the page's own height alone, so anything pinned to
// the bottom ends up under the keys. Under 80 px is the browser's own bars, and
// a pinched-in page is not a keyboard.
const KEYBOARD_MIN_PX = 80
function inset(): number {
  const v = window.visualViewport
  if (!v || v.scale > 1.05) return 0
  const px = Math.round(window.innerHeight - v.height - v.offsetTop)
  return window.innerHeight - v.height >= KEYBOARD_MIN_PX ? Math.max(0, px) : 0
}
function subscribe(l: () => void): () => void {
  const v = window.visualViewport
  v?.addEventListener('resize', l)
  v?.addEventListener('scroll', l)
  return () => { v?.removeEventListener('resize', l); v?.removeEventListener('scroll', l) }
}
export function useKeyboardInset(): number {
  return useSyncExternalStore(subscribe, inset, () => 0)
}
