import Link from 'next/link'
import { createClient } from '@/lib/supabase-server'
import { resolveRanchId } from '@/lib/ranch-membership'
import { CONTACT_EMAIL, OPERATOR_NAME } from '@/lib/legal'
import { privateTitle } from '@/lib/private-title'
import { headers } from 'next/headers'
import { phonePlatform, PHONE_PATH } from '@/lib/phone'
import SiteHeader from '@/app/components/SiteHeaderServer'
import { Card } from '@/app/components/ui/Card'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import ProfileForm from './ProfileForm'
import RanchNameCard from './RanchNameCard'
import RanchPeopleCard from './RanchPeopleCard'
import CopyRecordsRow from './CopyRecordsRow'
import { membershipRole } from '@/lib/invitations'
import SignOutButton from './SignOutButton'
import ShareButton from '@/app/components/ShareButton'
import SignInGate from '@/app/components/SignInGate'

// ─── /account (Block 6A) ──────────────────────────────────────────────────────
// Behind the header's Account button: identity · ranch settings · crew and
// access · preferences · help · sign out. One page, in that order.
export const dynamic = 'force-dynamic'
export const generateMetadata = () => privateTitle('Account')

const link = 'inline-flex min-h-[48px] items-center font-dm-sans text-[16px] font-semibold text-brand underline underline-offset-2'

export default async function AccountPage() {
  const supabase = await createClient()
  // Session 1 (2): the walkthrough for the phone in hand; a desktop gets no line.
  const ua = (await headers()).get('user-agent') ?? ''
  const installPlatform = phonePlatform(ua)
  const { data: { user } } = await supabase.auth.getUser()
  // Block 49 (R1): settings have no example — the sign-in sheet opens here, over one line.
  if (!user) return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        <h1 className="type-page-heading text-ink">Account</h1>
        <SignInGate returnTo="/account"><p className="mt-2 font-dm-sans text-[17px] text-ink">Sign in to see your account.</p></SignInGate>
      </main>
    </>
  )
  const ranchId = await resolveRanchId(supabase, user.id).catch(() => null)
  // Block 71: the copy is the owner's. The route decides again; this only picks which row to paint.
  const isOwner = ranchId ? (await membershipRole(supabase, user.id, ranchId).catch(() => null)) === 'owner' : false
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        <p className={EYEBROW}>Signed in</p>
        {/* Block 11 (11.14) — the heading was the raw address, and a real one
            wraps to two lines at 390px before the page has said anything. The
            page is called Account; the address is a fact ABOUT the account and
            belongs under it, at a size that can wrap without shouting. */}
        <h1 className="mt-1 type-page-heading text-ink">Account</h1>
        <p className="mt-1 break-words font-dm-sans text-[16px] text-secondary-ink" data-audit="account-email">{user.email}</p>

        <section className="mt-6" aria-labelledby="acct-identity">
          <h2 id="acct-identity" className={`${EYEBROW} !text-ink`}>You</h2>
          <ProfileForm />
        </section>

        {/* Block 31: no heading over nothing. Without a ranch these sections do
            not exist; the middleware sends a ranchless person to /setup anyway. */}
        {ranchId && (<>
        <section className="mt-6" aria-labelledby="acct-ranch">
          <h2 id="acct-ranch" className={`${EYEBROW} !text-ink`}>Ranch settings</h2>
          <RanchNameCard />
          <CopyRecordsRow owner={isOwner} />
        </section>

        <section className="mt-6" aria-labelledby="acct-crew">
          <h2 id="acct-crew" className={`${EYEBROW} !text-ink`}>Crew and access</h2>
          <RanchPeopleCard />
          {/* Block 7.6 — the Messages link is gone. /messages renders "Page not
              found" while messaging is flagged off, and the flag has been off
              since the North Star v3 demotion. It was already invisible here
              (flagEnabled('messaging') hid it), so nothing on screen changes;
              what goes is a link to a dead page waiting for a flag flip. */}
        </section>
        </>)}

        <section className="mt-6" aria-labelledby="acct-prefs">
          <h2 id="acct-prefs" className={`${EYEBROW} !text-ink`}>Preferences</h2>
          <Card className="px-5 py-4">
            <ul className="divide-y divide-rule">
              <li><Link href="/weather/locations" className={link} data-audit="pref-counties">My Counties →</Link></li>
            </ul>
          </Card>
        </section>

        <section className="mt-6" aria-labelledby="acct-help">
          <h2 id="acct-help" className={`${EYEBROW} !text-ink`}>Help</h2>
          <Card className="px-5 py-4">
            <p className="font-dm-sans text-[16px] text-ink"><a href={`mailto:${CONTACT_EMAIL}`} className={link}>{CONTACT_EMAIL}</a></p>
            <p className="mt-1 font-dm-sans text-[15px] text-secondary-ink">{OPERATOR_NAME}. <Link href="/terms" className="inline-flex min-h-[48px] items-center underline underline-offset-2">Terms</Link> · <Link href="/privacy" className="inline-flex min-h-[48px] items-center underline underline-offset-2">Privacy</Link></p>
            <p className="mt-2"><Link href="/ranch/devices/setup" className={link}>Setting up a device →</Link></p>
            {/* Block 56A: one feedback control — Tell PK, in the header, on every screen. */}
            <p className="mt-2 font-dm-sans text-[15px] text-secondary-ink" data-audit="help-feedback">Want something, or something wrong? Tap Tell PK at the top of any screen.</p>
            {/* Block 62: one line back to the three steps; the installed app has nothing to put anywhere. */}
            {installPlatform && ranchId && <p className="mt-2 [@media(display-mode:standalone)]:hidden"><a href={PHONE_PATH} className={link} data-audit="install-line">Put Dryline on this phone →</a></p>}
          </Card>
        </section>

        {/* Block 11 (11.4) — the feedback pill floated over content on every
            screen. It lives here now, in the flow, where it covers nothing. */}
        {/* Block 11 (11.8) — Share left the identity bar, which repeated on
            four surfaces. A signed-in person shares from here; the public
            county page keeps its own, because that is the funnel. */}
        <section className="mt-6" aria-labelledby="acct-share">
          <h2 id="acct-share" className={`${EYEBROW} !text-ink`}>Share Dryline</h2>
          <Card className="px-5 py-4">
            <div className="mt-3"><ShareButton surface="dashboard" /></div>
          </Card>
        </section>

        {/* Block 12 (12.4) — the trash lives behind Account and is linked from
            nowhere else. PK never sees it unless he goes looking. */}
        <section className="mt-6" aria-labelledby="acct-trash">
          <h2 id="acct-trash" className={`${EYEBROW} !text-ink`}>Trash</h2>
          <Card className="px-5 py-4">
            <p className="font-dm-sans text-[16px] text-ink">Deleted things wait seven days.</p>
            <Link href="/account/trash" className="mt-2 inline-flex min-h-[48px] items-center font-dm-sans text-[16px] font-semibold text-brand underline underline-offset-2" data-audit="account-trash">Open the trash →</Link>
          </Card>
        </section>

        <section className="mt-6" aria-labelledby="acct-signout">
          <h2 id="acct-signout" className={`${EYEBROW} !text-ink`}>Sign out</h2>
          <Card className="px-5 py-4">
            
            <SignOutButton />
          </Card>
        </section>
      </main>
    </>
  )
}
