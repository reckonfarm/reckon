import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { createClient } from '@/lib/supabase-server'
import { getRanch } from '@/lib/ranch-membership'
import { isInAppBrowser, phonePlatform, PHONE_PATH } from '@/lib/phone'
import { privateTitle } from '@/lib/private-title'
import OnThisPhone from './OnThisPhone'

// ─── /on-this-phone — three steps after joining (Block 62, ruling 2) ─────────
// Where an invited person lands once the accept succeeds, on a phone that is
// not yet the installed app: the ranch they are on, how to put Dryline on the
// home screen, and what to do if the new icon opens signed out. Account links
// back to it ("Put Dryline on this phone"). A desktop has nothing to install
// and goes to the ranch; the installed app leaves from the client, which is
// the only side that knows it is one.
export const dynamic = 'force-dynamic'
export const generateMetadata = () => privateTitle('Put Dryline on this phone')

export default async function OnThisPhonePage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/signin?next=${PHONE_PATH}`)
  const ua = (await headers()).get('user-agent') ?? ''
  const platform = phonePlatform(ua)
  if (!platform) redirect('/home')
  const ranch = await getRanch(supabase, user.id).catch(() => null)
  if (!ranch) redirect('/home')
  return <OnThisPhone ranch={ranch.name?.trim() || 'your ranch'} email={user.email ?? ''} platform={platform} inApp={isInAppBrowser(ua)} />
}
