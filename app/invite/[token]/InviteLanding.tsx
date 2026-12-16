'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Card } from '@/app/components/ui/Card'
import { Button } from '@/app/components/ui/Button'
import { signOutEverywhere } from '@/lib/private-state'
import type { InviteView } from '@/lib/invitations'
import { isStandalone, ownBrowser, phonePlatform, PHONE_PATH, type PhonePlatform } from '@/lib/phone'

const CTA = 'inline-flex min-h-[52px] w-full items-center justify-center rounded-lg px-5 font-dm-sans text-[17px] font-semibold'

export default function InviteLanding({ token, view, signedInEmail, inApp }: { token: string; view: InviteView; signedInEmail: string | null; inApp: { app: string | null; platform: PhonePlatform | null } | null }) {
  const next = encodeURIComponent(`/invite/${token}`)
  const matches = !!signedInEmail && signedInEmail === view.invited_email
  const [state, setState] = useState<'idle' | 'joining' | 'joined' | 'failed'>('idle')
  const [error, setError] = useState('')
  const started = useRef(false)
  const [copied, setCopied] = useState<'no' | 'yes' | 'show'>('no')
  const [here, setHere] = useState('')   // this invite's own address, once the browser has said what it is

  async function join() {
    setState('joining'); setError('')
    try {
      const res = await fetch('/api/invitations/accept', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setError((j as { error?: string }).error ?? 'Could not accept the invitation.'); setState('failed'); return }
      setState('joined')
      // Hard navigation on purpose: the ranch home is server-resolved from the
      // new membership, and the installed PWA drops client navigations.
      // Block 62 (ruling 2): a phone that is not the installed app goes to the
      // three steps first; the installed app and a desktop go straight in.
      window.location.assign(!isStandalone() && phonePlatform(navigator.userAgent) ? PHONE_PATH : '/home')
    } catch { setError('Could not reach the ranch — check your connection and try again.'); setState('failed') }
  }
  // Signed in as the invited person and the invite is open → join without another tap.
  useEffect(() => {
    if (view.state === 'open' && matches && !started.current) { started.current = true; join() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.state, matches])

  async function signOutAndSwitch() {
    // Block 5D: an account switch clears the previous person's private state too.
    await signOutEverywhere(`/signin?next=${next}`)
  }

  const ranch = view.ranch_name ?? 'a ranch'
  const browser = ownBrowser(inApp?.platform ?? null)
  async function copyLink() {
    const link = `${window.location.origin}/invite/${token}`
    try { await navigator.clipboard.writeText(link); setCopied('yes'); setTimeout(() => setCopied('no'), 2_000) }
    catch { setHere(link); setCopied('show') }
  }

  if (view.state !== 'open') {
    const why = view.state === 'expired' ? 'This invitation has expired.' : view.state === 'revoked' ? 'This invitation was deleted.' : view.state === 'accepted' ? 'This invitation has already been used.' : 'This invitation link is not valid.'
    return (
      <Card shadow="soft" className="p-6" data-audit="invite-closed">
        <h1 className="font-fraunces text-2xl font-semibold text-forest-green">{why}</h1>
        <p className="mt-2 font-dm-sans text-[16px] leading-relaxed text-ink">
          {view.state === 'accepted' && matches ? 'You are already on this ranch.' : `Ask ${view.inviter ?? 'the ranch owner'} to send a new one.`}
        </p>
        {view.state === 'accepted' && matches && <Link href="/home" className={`${CTA} mt-4 bg-forest-green text-cream`}>Open {ranch}</Link>}
      </Card>
    )
  }

  return (
    <>
    {/* Block 62 (ruling 1): inside another app's browser this card leads, and
        nothing above it competes. The buttons under it still work. */}
    {inApp && (
      <Card shadow="soft" className="mb-4 border-rust/30 p-6" data-audit="invite-inapp">
        <h1 className="font-fraunces text-2xl font-semibold text-forest-green sm:text-3xl">Open this in {browser} first.</h1>
        <p className="mt-2 font-dm-sans text-[17px] leading-relaxed text-ink">An account made inside this app&rsquo;s browser is forgotten.</p>
        <ol className="mt-3 list-decimal space-y-1 pl-6 font-dm-sans text-[17px] leading-relaxed text-ink" data-audit="invite-inapp-steps">
          <li>Tap the <span className="font-semibold">•••</span> menu in the corner of {inApp.app ?? 'this app'}.</li>
          <li>Tap <span className="font-semibold">Open in {browser}</span>. It may say <span className="font-semibold">Open in browser</span>.</li>
        </ol>
        <p className="mt-3 font-dm-sans text-[17px] text-ink">No menu? Copy the link and paste it into {browser}.</p>
        <button type="button" onClick={copyLink} className={`${CTA} mt-3 bg-forest-green text-cream`} data-audit="invite-inapp-copy">{copied === 'yes' ? 'Copied' : 'Copy link'}</button>
        {copied === 'show' && <p className="mt-2 break-all font-dm-sans text-[16px] text-ink" data-audit="invite-inapp-link">{here}</p>}
      </Card>
    )}
    <Card shadow="soft" className="p-6" data-audit="invite-open">
      {inApp
        ? <h2 className="font-fraunces text-2xl font-semibold text-forest-green sm:text-3xl">{view.inviter ?? 'Someone'} invited you to {ranch}.</h2>
        : <h1 className="font-fraunces text-2xl font-semibold text-forest-green sm:text-3xl">{view.inviter ?? 'Someone'} invited you to {ranch}.</h1>}

      {!signedInEmail && (
        <div className="mt-6 space-y-3" data-audit="invite-ctas">
          <Link href={`/signin?mode=signup&next=${next}`} className={`${CTA} bg-forest-green text-cream`}>Create your account</Link>
          <Link href={`/signin?next=${next}`} className={`${CTA} border border-forest-green/25 text-forest-green`}>I already have an account</Link>
          <p className="font-dm-sans text-[16px] text-ink">Use {view.invited_email} — the invitation is for that address.</p>
        </div>
      )}

      {signedInEmail && !matches && (
        <div className="mt-6" data-audit="invite-mismatch">
          <p className="font-dm-sans text-[16px] leading-relaxed text-forest-green">
            This invitation is for <span className="font-semibold">{view.invited_email}</span>. You are signed in as <span className="font-semibold">{signedInEmail}</span>, so it can&rsquo;t be accepted from this account.
          </p>
          <Button type="button" variant="secondary" className="mt-3" onClick={signOutAndSwitch}>Sign out and use {view.invited_email}</Button>
        </div>
      )}

      {signedInEmail && matches && (
        <div className="mt-6" role="status" aria-live="polite" data-audit="invite-joining">
          {state === 'joining' || state === 'idle' ? <p className="font-dm-sans text-[16px] text-forest-green">Joining {ranch}…</p>
            : state === 'joined' ? <p className="font-dm-sans text-[16px] text-forest-green">You&rsquo;re in. Opening {ranch}…</p>
            : (
              <>
                <p className="font-dm-sans text-[16px] font-medium text-warning" role="alert">{error}</p>
                <Button type="button" className="mt-3" onClick={join}>Try again</Button>
              </>
            )}
        </div>
      )}
    </Card>
    </>
  )
}
