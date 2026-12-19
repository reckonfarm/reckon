import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import { resolveRanchId } from '@/lib/ranch-membership'
import SiteHeader from '@/app/components/SiteHeaderServer'
import SetupForm from './SetupForm'
import { countyByFips, rememberedFips } from '@/lib/morning/county'

// ─── Block 31: the one setup screen ─────────────────────────────────────────
// A signed-in person with no ranch sees only this: name the ranch, pick the
// county, one button. It makes the ranch with them as owner and lands them on
// Today. The middleware sends every ranch screen here until then, and sends
// this screen to Today once there is a ranch; this page checks the same two
// things itself, so a stale cookie cannot show it to the wrong person.
export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Set up your ranch — Dryline' }

export default async function SetupPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/signin?next=/setup')
  if (await resolveRanchId(supabase, user.id)) redirect('/today')
  // Block 74 (F-006): the county picked on the front page carries in. Only a county the
  // person PICKED is remembered on the phone (an IP guess never is — lib/morning/county.ts),
  // so setup starts on it and does not ask again; Change is still one tap.
  const picked = await rememberedFips()
  const county = picked ? await countyByFips(picked).catch(() => null) : null
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-5" data-audit="column">
        <h1 className="font-fraunces text-[28px] font-semibold leading-tight text-ink">Name your ranch</h1>
        <SetupForm initialCounty={county ? { id: county.id, fips: county.fips, name: county.name, state: county.state } : null} />
      </main>
    </>
  )
}
