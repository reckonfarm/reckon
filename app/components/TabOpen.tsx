'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { trackEvent } from '@/lib/analytics'
import { useSession } from '@/lib/sign-in-sheet'

// ─── Count which tab gets opened (Block 52, ruling 3) ────────────────────────
// Once per page view, one Vercel event: tab_open, with the tab the page sits
// under and whether the phone was signed in. Nothing else — no account, no
// ranch, no county. A page outside the four tabs sends nothing. It waits for
// the session to be known, so a signed-in open is never counted as signed out.
const tabOf = (p: string): 'today' | 'ranch' | 'markets' | 'weather' | null =>
  p === '/' || p === '/today' ? 'today'
    : p.startsWith('/ranch') ? 'ranch'
      : p.startsWith('/markets') ? 'markets'
        : p.startsWith('/weather') ? 'weather'
          : null

export default function TabOpen() {
  const pathname = usePathname()
  const session = useSession()
  const sent = useRef<string | null>(null)
  useEffect(() => {
    const tab = tabOf(pathname)
    if (!tab || session === 'unknown' || sent.current === pathname) return
    sent.current = pathname
    trackEvent('tab_open', { tab, signed_in: session === 'in' })
  }, [pathname, session])
  return null
}
