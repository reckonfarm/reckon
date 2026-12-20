'use client'

import { useEffect } from 'react'
import { useSession } from '@/lib/sign-in-sheet'
import { appOpened } from '@/lib/app-opens'

// ─── Who opened the app (Block 55) ───────────────────────────────────────────
// Mounted once in the root layout, which lives for the whole visit. Signed in,
// it notes the open after the page is idle, and again when the app comes back
// to the front or finds signal — a home-screen app can stay alive for days and
// never load a page twice. Signed out it does nothing. It paints nothing.
export default function AppOpened() {
  const session = useSession()
  useEffect(() => {
    if (session !== 'in') return
    // Safari on an older iPhone has no requestIdleCallback; two seconds does there.
    const hasIdle = 'requestIdleCallback' in window
    const first = hasIdle ? null : window.setTimeout(appOpened, 2000)
    if (hasIdle) window.requestIdleCallback(appOpened, { timeout: 5000 })
    const front = () => { if (document.visibilityState === 'visible') appOpened() }
    document.addEventListener('visibilitychange', front)
    window.addEventListener('online', appOpened)
    return () => {
      if (first != null) window.clearTimeout(first)
      document.removeEventListener('visibilitychange', front)
      window.removeEventListener('online', appOpened)
    }
  }, [session])
  return null
}
