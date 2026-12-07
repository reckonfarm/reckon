'use client'

import { useEffect } from 'react'
import { trackEvent } from '@/lib/analytics'
import { localDay } from '@/lib/install-moments'
import { MORNING_DAYS_KEY, noteMorningOpen } from '@/lib/morning/days'

// ─── Count the days he comes back (Block 51, ruling 3) ───────────────────────
// Once a calendar day, one Vercel event: morning_open, with how many of the
// last seven days this phone opened the page and whether it was signed in. The
// list of days lives on the phone and nowhere else. A phone that will not keep
// it (private mode) sends nothing — an open that cannot be told from a repeat
// would only inflate the count.
export default function MorningOpen({ signedIn }: { signedIn: boolean }) {
  useEffect(() => {
    try {
      const raw = localStorage.getItem(MORNING_DAYS_KEY)
      const { days, fresh } = noteMorningOpen(localDay(), raw ? JSON.parse(raw) : [])
      if (!fresh) return
      localStorage.setItem(MORNING_DAYS_KEY, JSON.stringify(days))
      trackEvent('morning_open', { days_in_last_7: days.length, signed_in: signedIn })
    } catch { /* no storage: nothing is sent */ }
    // Once per mount; the day list decides whether it is today's first.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
