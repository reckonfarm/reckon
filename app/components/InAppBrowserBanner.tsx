'use client'

import { LAYER } from '@/lib/layers'
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isInAppBrowser, isStandalone, PHONE_PATH } from '@/lib/phone'

// Dismissible nudge shown ONLY inside embedded/in-app browsers (Facebook/Instagram/
// etc. WKWebView), which use isolated, often-ephemeral cookie jars — so a session
// signed in there may not survive to the next visit. We can't fix another app's
// cookie store, so we steer users to a persistent context: real Safari, or the
// PWA home-screen app (we already ship the manifest + icon). Purely additive — it
// touches no auth logic and never renders in normal Safari/Chrome or the installed app.

// The UA signatures and the standalone test live in lib/phone (Block 48).

const DISMISS_KEY = 'dryline_iab_dismissed'

export default function InAppBrowserBanner() {
  const [show, setShow] = useState(false)
  const pathname = usePathname()

  useEffect(() => {
    try {
      if (sessionStorage.getItem(DISMISS_KEY) === '1') return
    } catch { /* sessionStorage unavailable */ }
    if (isStandalone()) return // already in the durable home-screen context
    if (isInAppBrowser(navigator.userAgent)) setShow(true)
  }, [])

  function dismiss() {
    setShow(false)
    try { sessionStorage.setItem(DISMISS_KEY, '1') } catch { /* ignore */ }
  }

  // Block 62 (ruling 1): on an invite the page's own card leads and nothing competes with it.
  if (!show || pathname.startsWith('/invite/') || pathname === PHONE_PATH) return null

  return (
    <div className="sticky top-0 border-b border-rust/20 bg-rust/[0.06] px-4 py-2.5" style={{ zIndex: LAYER.banner }} data-audit="inapp-banner">
      <div className="mx-auto flex max-w-2xl items-start gap-3">
        <svg className="mt-0.5 h-4 w-4 flex-shrink-0 text-rust" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8h.01M11 12h1v4h1" />
        </svg>
        <p className="flex-1 font-dm-sans text-[14px] leading-relaxed text-forest-green">
          <span className="font-semibold">To stay signed in,</span> open Dryline in Safari — tap the
          <span className="font-medium"> ••• / share icon</span> and choose <span className="font-medium">Open in Browser</span>,
          or <span className="font-medium">Add to Home Screen</span> for an app that keeps you logged in.
        </p>
        <button
          onClick={dismiss}
          aria-label="Close"
          className="-mr-1 flex-shrink-0 rounded-lg p-1 text-secondary-ink hover:text-forest-green"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  )
}
