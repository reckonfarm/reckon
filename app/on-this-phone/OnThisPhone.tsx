'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { IosRows, AndroidRows } from '@/app/components/install-art'
import { noteDismissed, noteInstalled } from '@/lib/install-moments'
import { trackEvent } from '@/lib/analytics'
import { isStandalone, ownBrowser, PHONE_PATH, type PhonePlatform } from '@/lib/phone'

// The three steps. This screen IS the install ask (ruling 2): showing it
// starts the same 14 quiet days "Not now" does, so the Block 48 sheet does not
// ask a second time, and an install from here quiets it for good.

type Prompt = { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
declare global { interface Window { __dlInstall?: Prompt | null } }

// Chrome's own install prompt, held by the root layout's inline script. It can
// arrive after this paints, so the read subscribes to the event that brings it.
const onPrompt = (cb: () => void) => { window.addEventListener('beforeinstallprompt', cb); return () => window.removeEventListener('beforeinstallprompt', cb) }

const words = 'font-dm-sans text-[17px] leading-snug text-ink'
const big = 'w-full min-h-[56px] rounded-xl bg-forest-green font-dm-sans text-[18px] font-semibold text-cream disabled:opacity-60'

export default function OnThisPhone({ ranch, email, platform, inApp }: { ranch: string; email: string; platform: PhonePlatform; inApp: boolean }) {
  const canPrompt = useSyncExternalStore(onPrompt, () => !!window.__dlInstall, () => false)
  const [asked, setAsked] = useState(false)
  const [done, setDone] = useState(false)
  const [copied, setCopied] = useState<'no' | 'yes' | 'show'>('no')
  const [here, setHere] = useState('')

  useEffect(() => {
    // Already the installed app: there is nothing to put anywhere.
    if (isStandalone()) { window.location.replace('/home'); return }
    noteDismissed()
    trackEvent('install_prompt_shown', { platform, in_app: inApp, after_invite: true })
  }, [platform, inApp])

  const install = async () => {
    const p = window.__dlInstall
    if (!p) return
    setAsked(true)
    try {
      await p.prompt()
      const { outcome } = await p.userChoice
      window.__dlInstall = null
      if (outcome === 'accepted') { noteInstalled(); setDone(true); trackEvent('install_accepted', { platform }) }
    } catch { /* the browser withdrew its prompt; the menu steps are still true */ }
    setAsked(false)
  }
  const copyLink = async () => {
    const link = `${window.location.origin}${PHONE_PATH}`
    try { await navigator.clipboard.writeText(link); setCopied('yes'); setTimeout(() => setCopied('no'), 2_000) }
    catch { setHere(link); setCopied('show') }
  }
  const browser = ownBrowser(platform)

  return (
    <main className="mx-auto max-w-2xl px-4 py-5 sm:px-5" data-audit="on-this-phone">
      <h1 className="font-fraunces text-[28px] font-semibold leading-tight text-forest-green" data-audit="phone-ranch">You&rsquo;re on {ranch}.</h1>
      <ol className="mt-4 space-y-4">
        <li data-audit="phone-step-1">
          <p className={`${words} font-semibold`}>1. Put Dryline on your home screen.</p>
          <div className="mt-2">
            {inApp ? (
              <div className="space-y-2" data-audit="phone-inapp">
                <p className={words}>Open this in {browser} first. This app&rsquo;s browser cannot add it.</p>
                <button type="button" onClick={copyLink} className={big} data-audit="phone-copy">{copied === 'yes' ? 'Copied' : 'Copy link'}</button>
                {copied === 'show' && <p className="break-all font-dm-sans text-[16px] text-ink">{here}</p>}
              </div>
            ) : platform === 'ios' ? (
              <IosRows audit="phone-pictures" />
            ) : done ? (
              <p className={`${words} font-semibold text-forest-green`} data-audit="phone-installed">Dryline is on your home screen.</p>
            ) : canPrompt ? (
              <button type="button" onClick={install} disabled={asked} className={big} data-audit="phone-install">Add to home screen</button>
            ) : (
              <AndroidRows audit="phone-pictures" />
            )}
          </div>
        </li>
        <li data-audit="phone-step-2"><p className={`${words} font-semibold`}>2. Open Dryline from the home screen.</p></li>
        <li data-audit="phone-step-3">
          <p className={words}><span className="font-semibold">3.</span> If {ranch} is not there, tap <span className="font-semibold">Sign in</span> and use <span className="break-words font-semibold" data-audit="phone-email">{email}</span>. It will email you a code.</p>
        </li>
      </ol>
      <a href="/home" className="mt-3 inline-flex min-h-[48px] items-center font-dm-sans text-[17px] text-secondary-ink underline underline-offset-2" data-audit="phone-not-now">Not now — open {ranch} here</a>
    </main>
  )
}
