import type { Metadata } from 'next'
import FrontDoor from '@/app/components/FrontDoor'

// ─── /pilot — what the ranch record is (Block 53, ruling 2) ───────────────────
// One tap from the morning page ("Keep your own record"): three lines, the
// price line, one Try it button, the county link, one example screen.

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: {
    absolute: 'Dryline — Your ranch, on the record.',
  },
  description: 'The record of your whole outfit — hay, cattle, ground, rain — that everyone on the place can see. Works with no signal. No hardware to buy. $99 a year after the free start, everyone on the place included. Stop any time.',
}

export default function Pilot() {
  return <FrontDoor />
}
