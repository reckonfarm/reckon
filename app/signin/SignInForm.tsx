'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase-browser'
import { trackEvent } from '@/lib/analytics'
import { isStandalone, never } from '@/lib/phone'

const INPUT_CLS =
  'w-full rounded-lg border border-forest-green/20 bg-white px-4 py-3 font-dm-sans text-[16px] text-forest-green placeholder:text-secondary-ink focus:border-forest-green/50 focus:outline-none'

const BTN_CLS =
  'w-full min-h-[48px] rounded-lg bg-forest-green px-4 py-3 font-dm-sans text-[16px] font-medium text-cream hover:bg-forest-green/90 disabled:opacity-50 transition-colors'

const LINK_CLS =
  'inline-flex min-h-[48px] items-center font-dm-sans text-[16px] text-secondary-ink hover:text-forest-green transition-colors'

// Shown only when explicitly enabled, so we can ship password without Google.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true'

const RESEND_SECONDS = 30
// A sign-in that hangs must say so (Block 6 audit: a submit that does nothing
// reads as "the app won't let me in"). Every auth call races this clock.
const AUTH_TIMEOUT_MS = 20_000
const TIMEOUT_MSG = 'No answer from the sign-in service after 20 seconds — check your signal and try again.'
function withTimeout<T>(p: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(TIMEOUT_MSG)), AUTH_TIMEOUT_MS)
    p.then(v => { clearTimeout(t); resolve(v) }, e => { clearTimeout(t); reject(e) })
  })
}

// Map the handful of common raw Supabase auth errors to plain language with a next
// step. UNKNOWN errors pass through untouched — we never hide real information behind
// a generic message. (Kept as substring checks: Supabase's strings are stable enough
// to match but not versioned enough to trust exactly.)
function friendlyError(message: string, ctx: 'signin' | 'signup' | 'otp'): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials'))
    return "That email and password don't match — try again, or email yourself a code instead."
  if (m.includes('already registered'))
    return 'An account with this email already exists — sign in instead.'
  if (m.includes('rate limit'))
    return 'Too many attempts — wait a minute, then try again.'
  if (ctx === 'otp' && (m.includes('expired') || m.includes('invalid')))
    return 'That code is wrong or expired — check the newest email, or resend the code.'
  return message
}

export default function SignInForm({
  next,
  initialMode,
  inSheet = false,
}: {
  // Post-auth landing — validated server-side in page.tsx (internal path or /watchlist).
  next: string
  // 'signup' opens straight in create-account mode (the FrontDoor CTA path).
  initialMode: 'signin' | 'signup'
  // Block 49: inside the sign-in sheet the page is still behind it — no "Back to Dryline".
  inSheet?: boolean
}) {

  // Block 62 (ruling 3): the installed app, opened signed out, says why once and
  // offers the emailed code first — a hand who joined in the browser may have no
  // password in his head. The password stays one tap under it. Creating an
  // account is untouched.
  const installed = useSyncExternalStore(never, isStandalone, () => false)
  // Top-level method. Password is the primary path; OTP is the fallback —
  // until the person picks one, the installed app leads with the code.
  const [picked, setView] = useState<'password' | 'otp' | null>(null)
  const view = picked ?? (installed && initialMode === 'signin' ? 'otp' : 'password')
  const onceLine = installed && initialMode === 'signin'
    ? <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="signin-installed-line">Sign in once on this phone. After that it stays signed in.</p>
    : null

  // Shared
  const [email, setEmail]     = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  // Set the moment a session exists: the form says so and hands the browser a
  // FULL navigation (the installed home-screen app drops client navigation,
  // and the server must re-read the cookie anyway). Never a silent success.
  const [done, setDone]       = useState(false)

  // Password mode
  const [password, setPassword]       = useState('')
  const [pwMode, setPwMode]           = useState<'signin' | 'signup'>(initialMode)
  const [signupSent, setSignupSent]   = useState(false)

  // OTP mode
  const [step, setStep] = useState<'email' | 'code'>('email')
  const [code, setCode] = useState('')
  // Resend countdown — armed each time a code is sent; setState happens inside the
  // timer CALLBACK (subscribe-to-external-system), never the effect body.
  const [resendIn, setResendIn] = useState(0)
  useEffect(() => {
    if (step !== 'code' || resendIn <= 0) return
    const t = setTimeout(() => setResendIn(s => s - 1), 1000)
    return () => clearTimeout(t)
  }, [step, resendIn])

  function resetMessages() {
    setError(null)
  }

  // Clear a stale error the moment the user edits a field — a red message must never
  // sit under the form describing an attempt they've already moved past.
  function clearErrorOnEdit() {
    if (error) setError(null)
  }

  async function landed(event: 'signin_completed' | 'signup_completed') {
    setDone(true)
    trackEvent(event)
    await fetch('/api/auth/sync', { method: 'POST' }).catch(() => {})
    window.location.replace(next)
  }
  // Runs one auth call with the clock and the button's state handled in one
  // place: loading can never stick, and a thrown error is a message, not silence.
  async function attempt<T extends { error: { message: string } | null }>(call: () => Promise<T>, ctx: 'signin' | 'signup' | 'otp'): Promise<T | null> {
    setLoading(true)
    resetMessages()
    try {
      const r = await withTimeout(call())
      if (r.error) { setError(friendlyError(r.error.message, ctx)); return null }
      return r
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Could not reach the sign-in service — try again.')
      return null
    } finally { setLoading(false) }
  }

  // ---- Password ----------------------------------------------------------

  async function signInPassword(e: React.FormEvent) {
    e.preventDefault()
    const r = await attempt(() => createClient().auth.signInWithPassword({ email, password }), 'signin')
    if (r) await landed('signin_completed')
  }

  async function signUpPassword(e: React.FormEvent) {
    e.preventDefault()
    const r = await attempt(() => createClient().auth.signUp({
      email,
      password,
      options: {
        // Used only when "Confirm email" is ON: link returns to the existing
        // callback page, which verifies the token_hash and lands on `next`.
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    }), 'signup')
    if (!r) return
    // Confirm email OFF → a session is returned immediately.
    if (r.data.session) { await landed('signup_completed'); return }
    // Confirm email ON → no session yet; user must click the email link.
    setSignupSent(true)
  }

  async function signInGoogle() {
    setLoading(true)
    resetMessages()
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/oauth?next=${encodeURIComponent(next)}`,
      },
    })
    // On success the browser is redirected to Google, so we only land here on error.
    if (error) { setError(error.message); setLoading(false) }
  }

  // ---- OTP ---------------------------------------------------------------

  // Shared by the send-code form submit AND the resend link on the code screen.
  async function requestCode(): Promise<boolean> {
    const r = await attempt(() => createClient().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true },
    }), 'otp')
    if (!r) return false
    setResendIn(RESEND_SECONDS)
    return true
  }

  async function sendCode(e: React.FormEvent) {
    e.preventDefault()
    if (await requestCode()) setStep('code')
  }

  async function resendCode() {
    setCode('')
    await requestCode()
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault()
    const r = await attempt(() => createClient().auth.verifyOtp({ email, token: code, type: 'email' }), 'otp')
    if (r) await landed('signin_completed')
  }

  // ---- OTP views (unchanged behaviour) -----------------------------------

  if (view === 'otp' && step === 'code') {
    return (
      <div className="w-full max-w-sm">
        <p className="font-fraunces text-2xl font-semibold text-forest-green">
          Check your email
        </p>
        <p className="mt-1 font-dm-sans text-[16px] text-secondary-ink">
          We sent a 6-digit code to{' '}
          <strong className="text-forest-green">{email}</strong>.
        </p>
        <form onSubmit={verifyCode} className="mt-6 space-y-3">
          <div>
            <label className="block mb-1 text-[14px] font-medium text-secondary-ink font-dm-sans">
              Enter the code from your email
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              autoComplete="one-time-code"
              value={code}
              onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); clearErrorOnEdit() }}
              placeholder="123456"
              required
              autoFocus
              className="w-full rounded-lg border border-forest-green/20 bg-white px-4 py-3 font-dm-sans text-2xl font-semibold tracking-[0.35em] text-forest-green text-center placeholder:text-secondary-ink placeholder:font-normal placeholder:text-base placeholder:tracking-normal focus:border-forest-green/50 focus:outline-none"
            />
          </div>
          {error && <p className="font-dm-sans text-[16px] text-rust">{error}</p>}
          <button type="submit" disabled={loading || done || code.length < 6} className={BTN_CLS}>
            {done ? 'Signed in — opening your ranch…' : loading ? 'Verifying…' : 'Sign in'}
          </button>
        </form>
        <div className="mt-4 flex items-center justify-between">
          <button
            onClick={() => { setStep('email'); setCode(''); setError(null) }}
            className={LINK_CLS}
          >
            ← Use a different email
          </button>
          {resendIn > 0 ? (
            <span className="font-dm-sans text-[16px] text-secondary-ink tabular-nums">
              Resend in {resendIn}s
            </span>
          ) : (
            <button onClick={resendCode} disabled={loading} className={LINK_CLS}>
              Resend code
            </button>
          )}
        </div>
      </div>
    )
  }

  if (view === 'otp') {
    return (
      <div className="w-full max-w-sm">
        <img src="/brand/dryline-mark.svg" alt="" aria-hidden className="mb-4 h-10 w-auto" />
        <p className="font-fraunces text-2xl font-semibold text-forest-green">
          Sign in to Dryline
        </p>
        {onceLine}
        <p className="mt-1 font-dm-sans text-[16px] text-secondary-ink">
          We&apos;ll send a 6-digit code to your email.
        </p>
        <form onSubmit={sendCode} className="mt-6 space-y-3">
          <input
            type="email"
            value={email}
            onChange={e => { setEmail(e.target.value); clearErrorOnEdit() }}
            placeholder="you@example.com"
            autoComplete="email"
            required
            autoFocus
            className={INPUT_CLS}
          />
          {error && <p className="font-dm-sans text-[16px] text-rust">{error}</p>}
          <button type="submit" disabled={loading || done} className={BTN_CLS}>
            {loading ? 'Sending…' : 'Send code'}
          </button>
        </form>
        <div className="mt-6 flex items-center justify-between">
          <button
            onClick={() => { setView('password'); setError(null) }}
            className={LINK_CLS}
          >
            ← Use a password instead
          </button>
          {!inSheet && <Link href="/" className={LINK_CLS}>
            Back to Dryline
          </Link>}
        </div>
      </div>
    )
  }

  // ---- Password: "check your email" confirmation state -------------------

  if (signupSent) {
    return (
      <div className="w-full max-w-sm">
        <p className="font-fraunces text-2xl font-semibold text-forest-green">
          Confirm your email
        </p>
        <p className="mt-1 font-dm-sans text-[16px] text-secondary-ink">
          We sent a confirmation link to{' '}
          <strong className="text-forest-green">{email}</strong>. Click it to
          finish creating your account, then you&apos;ll be signed in.
        </p>
        <button
          onClick={() => { setSignupSent(false); setPwMode('signin'); setPassword(''); setError(null) }}
          className={`mt-6 inline-block ${LINK_CLS}`}
        >
          ← Back to sign in
        </button>
      </div>
    )
  }

  // ---- Password: primary view --------------------------------------------

  const isSignup = pwMode === 'signup'

  return (
    <div className="w-full max-w-sm">
      {/* The mark alone above the heading (brand, commit 3). The full stacked
          lockup was tried here first: its wordmark is Georgia spaced caps, and
          stacked over the Fraunces "Sign in to Dryline" it read as two brands
          saying the name twice in two faces — so the mark carries the brand and
          the existing heading keeps the name. */}
      <img src="/brand/dryline-mark.svg" alt="" aria-hidden className="mb-4 h-10 w-auto" />
      <p className="font-fraunces text-2xl font-semibold text-forest-green">
        {isSignup ? 'Create your account' : 'Sign in to Dryline'}
      </p>
      {!isSignup && onceLine}

      {GOOGLE_ENABLED && (
        <>
          <button
            type="button"
            onClick={signInGoogle}
            disabled={loading}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-lg border border-forest-green/20 bg-white px-4 py-3 font-dm-sans text-[16px] font-medium text-forest-green hover:bg-forest-green/5 disabled:opacity-50 transition-colors"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z" />
            </svg>
            Continue with Google
          </button>
          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-forest-green/15" />
            <span className="font-dm-sans text-[14px] text-secondary-ink">or</span>
            <span className="h-px flex-1 bg-forest-green/15" />
          </div>
        </>
      )}

      <form
        onSubmit={isSignup ? signUpPassword : signInPassword}
        className={`${GOOGLE_ENABLED ? '' : 'mt-6 '}space-y-3`}
      >
        <input
          type="email"
          value={email}
          onChange={e => { setEmail(e.target.value); clearErrorOnEdit() }}
          placeholder="you@example.com"
          autoComplete="email"
          required
          autoFocus
          className={INPUT_CLS}
        />
        <input
          type="password"
          value={password}
          onChange={e => { setPassword(e.target.value); clearErrorOnEdit() }}
          placeholder="Password"
          autoComplete={isSignup ? 'new-password' : 'current-password'}
          required
          minLength={6}
          className={INPUT_CLS}
        />
        {error && <p className="font-dm-sans text-[16px] text-rust">{error}</p>}
        <button type="submit" disabled={loading || done} className={BTN_CLS} data-audit="signin-submit">
          {done ? 'Signed in — opening your ranch…' : loading
            ? (isSignup ? 'Creating…' : 'Signing in…')
            : (isSignup ? 'Create account' : 'Sign in')}
        </button>
      </form>

      {isSignup && (
        <p className="mt-3 font-dm-sans text-[14px] leading-relaxed text-secondary-ink">
          By creating an account you agree to our{' '}
          <Link href="/terms" className="inline-flex min-h-[48px] items-center underline hover:text-forest-green">Terms</Link>
          {' '}and{' '}
          <Link href="/privacy" className="inline-flex min-h-[48px] items-center underline hover:text-forest-green">Privacy Policy</Link>.
        </p>
      )}

      {!isSignup && (
        <Link href="/auth/reset" className={`mt-3 inline-block ${LINK_CLS}`}>
          Forgot password?
        </Link>
      )}

      <p className="mt-4 font-dm-sans text-[16px] text-secondary-ink">
        {isSignup ? 'Already have an account? ' : "Don't have an account? "}
        <button
          type="button"
          onClick={() => { setPwMode(isSignup ? 'signin' : 'signup'); setError(null) }}
          className="inline-flex min-h-[48px] items-center px-1 font-medium text-forest-green hover:underline"
        >
          {isSignup ? 'Sign in' : 'Create one'}
        </button>
      </p>

      <div className="mt-6 flex items-center justify-between">
        <button
          onClick={() => { setView('otp'); setStep('email'); setError(null) }}
          className={LINK_CLS}
        >
          Email me a code instead
        </button>
        {!inSheet && <Link href="/" className={LINK_CLS}>
          Back to Dryline
        </Link>}
      </div>
    </div>
  )
}
