import { NextResponse } from 'next/server'

// ─── /start — where the installed app opens (Block 48, ruling R3) ─────────────
// The manifest's start_url. A home-screen launch lands on Today whoever is
// holding the phone: signed in it is the ranch's Today, signed out it is the
// morning page — weather, cattle and news with no tap (Block 51; it used to
// send a signed-out phone to Markets). /today decides which by the session, so
// this no longer reads one. The ?source=pwa the manifest adds is for the
// analytics line only; nothing branches on it. With no signal the service
// worker answers this navigation with the last Today it kept, the same as any
// other.
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const { origin } = new URL(request.url)
  return NextResponse.redirect(`${origin}/today`, 307)
}
