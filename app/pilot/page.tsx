import type { Metadata } from 'next'
import FrontDoor from '@/app/components/FrontDoor'

// ─── /pilot — the ranch record's pitch (Block 51, ruling 2) ───────────────────
// What used to be the home page, unchanged: the Fraunces hero, the two actions,
// the example ledger screen, the winter-pilot ask. The home page is the morning
// page now; this is one tap from it ("Keep your own record").

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: {
    absolute: 'Dryline — Your ranch, on the record.',
  },
  description: "A shared feeding record for your ranch — log the feed from your phone, see what's left, and leave the next person a clear handoff. Works with no signal and no hardware.",
}

export default async function Pilot() {
  return <FrontDoor />
}
