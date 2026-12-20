import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { resolveRanchId } from '@/lib/ranch-membership'
import SiteHeader from '@/app/components/SiteHeaderServer'
import Runout from './Runout'
import RunoutCarry from './RunoutCarry'

// ─── /runout — the first minute (Block 67) ────────────────────────────────────
// How long will your hay last? Two numbers, no account, and the answer paints
// as they are typed. Public, and the same page for everyone: nothing a person
// types here is in the address or in any request (lib/runout-kept).
//
// Signed in it is the same calculator and writes nothing, with one line to the
// ranch's own number — except in the one visit where "Save this to my ranch"
// carried the numbers through sign-up: RunoutCarry writes them once to the
// ranch the setup form just made, or says the ranch already has a hay record.
export const dynamic = 'force-dynamic'

const DESCRIPTION = 'Two numbers and you know about when your hay runs out. No sign-up.'
export const metadata: Metadata = {
  title: 'How long will your hay last?',
  description: DESCRIPTION,
  openGraph: { title: 'How long will your hay last?', description: DESCRIPTION },
}

export default async function RunoutPage({ searchParams }: { searchParams: Promise<{ keep?: string }> }) {
  const { keep } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const ranchId = user ? await resolveRanchId(supabase, user.id) : null
  // Back from sign-up with the numbers riding along and no ranch yet: the one setup screen is next.
  if (user && !ranchId && keep) redirect('/setup')
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-3 sm:px-5" data-audit="runout">
        <h1 className="font-fraunces text-[26px] font-semibold leading-tight text-ink">How long will your hay last?</h1>
        {ranchId && (
          <p className="font-dm-sans text-[17px] text-ink" data-audit="runout-own">
            Your ranch&apos;s own number is on <Link href="/ranch/hay" className="inline-flex min-h-[48px] items-center font-semibold text-forest-green underline underline-offset-2">the hay page</Link>.
          </p>
        )}
        {ranchId && <RunoutCarry ranchId={ranchId} />}
        <Runout who={!user ? 'out' : ranchId ? 'ranch' : 'no-ranch'} />
      </main>
    </>
  )
}
