import Link from 'next/link'
import Image from 'next/image'
import SiteHeader from '@/app/components/SiteHeaderServer'
import { Card } from '@/app/components/ui/Card'

// ─── /pilot — what the ranch record is, with one button (Block 53, ruling 2) ──
// One tap from the morning page ("Keep your own record"), and the page a
// rancher reads after a buddy texts him the link. It says what it is in three
// lines, what it costs in one and what stopping costs in one (Block 74), and has ONE button: Try it → sign-up. The
// county tool keeps a quiet link. The picture is a real capture of the ledger
// on a named fictional ranch ("Dry Creek Ranch") — never a mockup, never a
// real operation's data — and it comes after the button: a picture of a button
// is not a button.

export default function FrontDoor() {
  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-cream">
        <div className="mx-auto max-w-2xl px-4 py-10 sm:py-16">
          <h1 className="font-fraunces text-[36px] font-semibold leading-[1.1] tracking-tight text-ink sm:text-[48px]">
            Your ranch, on the record.
          </h1>
          <ul className="mt-5 space-y-3 font-dm-sans text-[17px] leading-snug text-ink">
            <li>The record of your whole outfit — hay, cattle, ground, rain — that everyone on the place can see.</li>
            <li>Works with no signal. Sends itself when you get back to service.</li>
            <li>Nothing goes on your cows. No hardware to buy.</li>
          </ul>
          <p className="mt-5 font-dm-sans text-[17px] font-semibold leading-snug text-forest-green" data-audit="pilot-price">
            Free while we&rsquo;re getting started. $99 a year after that. Everyone on the place included. Never per head.
          </p>
          <p className="mt-2 font-dm-sans text-[17px] leading-snug text-ink" data-audit="pilot-stop">
            Stop any time. You can still read your records and get a copy.
          </p>

          <div className="mt-6" data-audit="landing-actions">
            <Link href="/signin?mode=signup" className="inline-flex min-h-[56px] w-full items-center justify-center rounded-lg bg-forest-green px-6 font-dm-sans text-[18px] font-semibold text-cream hover:bg-forest-green/90" data-audit="pilot-try">
              Try it
            </Link>
          </div>
          <p className="mt-2 text-center font-dm-sans text-[16px] text-secondary-ink" data-audit="pilot-runout">
            Or <Link href="/runout" className="inline-flex min-h-[48px] items-center underline underline-offset-2 hover:text-forest-green">see how long your hay will last</Link>. Two numbers, no sign-up.
          </p>
          <p className="text-center">
            <Link href="/dashboard" className="inline-flex min-h-[48px] items-center font-dm-sans text-[16px] text-secondary-ink underline underline-offset-2 hover:text-forest-green" data-audit="pilot-county">
              Check your county&rsquo;s drought and programs
            </Link>
          </p>

          <section className="mt-8" aria-label="Example ranch record">
            <p className="mb-2 font-dm-sans text-[14px] font-medium uppercase tracking-wide text-secondary-ink">Example ranch record</p>
            <Card shadow="soft" className="overflow-hidden p-0">
              <Image
                src="/landing/ledger-answer.png"
                alt="The Dryline ledger after a feeding is logged: the entry reads Sent, then the answer — 4 bales recorded, 196 bales on hand from the last count, 4 fed since."
                width={732}
                height={475}
                priority
                className="h-auto w-full"
              />
            </Card>
          </section>
        </div>
      </main>
    </>
  )
}
