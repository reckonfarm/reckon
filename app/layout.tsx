import type { Metadata, Viewport } from "next";
import { Fraunces, DM_Sans } from "next/font/google";
import "./globals.css";
import BottomTabBar from '@/app/components/BottomTabBar'
import TabOpen from '@/app/components/TabOpen'
import AppOpened from '@/app/components/AppOpened'
import InAppBrowserBanner from '@/app/components/InAppBrowserBanner'
import InstallNudge from '@/app/components/InstallNudge'
import SignInSheet from '@/app/components/SignInSheet'
import { Suspense } from 'react'
import StandaloneCookie from '@/app/components/StandaloneCookie'
import RecordSheetHost from '@/app/components/RecordSheetHost'
import ServiceWorkerRegistration from '@/app/components/ServiceWorkerRegistration'
import EdgeSwipeBack from '@/app/components/EdgeSwipeBack'
import PullToRefresh from '@/app/components/PullToRefresh'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { flagEnabled } from '@/lib/flags'
import SiteFooter from '@/app/components/SiteFooter';

const fraunces = Fraunces({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-fraunces",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-dm-sans",
});

// One flag-gated description for all three metadata surfaces (default, OG, Twitter) —
// mirrors app/page.tsx and app/manifest.ts so no surface can advertise a flagged-off feature.
const siteDescription = flagEnabled('marketplace')
  ? "Dryline is a shared feeding record for your ranch — log the feed from your phone, see what's left, and leave the next person a clear handoff. County drought, program, weather, and market references included."
  : "Dryline is a shared feeding record for your ranch — log the feed from your phone, see what's left, and leave the next person a clear handoff. County drought, program, weather, and market references included."

export const metadata: Metadata = {
  title: {
    default: 'Dryline — Your ranch, on the record.',
    template: '%s — Dryline',
  },
  description: siteDescription,
  openGraph: {
    type: 'website',
    siteName: 'Dryline',
    title: 'Dryline — Your ranch, on the record.',
    description: siteDescription,
    images: [{ url: '/og-image.svg', width: 1200, height: 630, alt: 'Dryline' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Dryline — Your ranch, on the record.',
    description: siteDescription,
  },
  // /favicon.ico is provided by the app/favicon.ico file convention (auto-linked).
  // These add the PNG + SVG variants and the iOS home-screen icon.
  icons: {
    icon: [
      { url: '/favicon-32.png', type: 'image/png', sizes: '32x32' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    title: 'Dryline',
    statusBarStyle: 'default',
  },
};

export const viewport: Viewport = {
  themeColor: '#1B4332',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${fraunces.variable} ${dmSans.variable} antialiased`}
    >
      <body className="min-h-screen bg-cream text-forest-green">
        {/* Session 1 (2): Chrome offers its install prompt once, early — before React
            is awake to hear it. Caught here and held for the install buttons. */}
        <script dangerouslySetInnerHTML={{ __html: "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__dlInstall=e})" }} />
        <StandaloneCookie />
        {/* Block 49 (R1): the one sign-in sheet; every write control opens it when there is no session. */}
        <Suspense fallback={null}><SignInSheet /></Suspense>
        <InAppBrowserBanner />
        {children}
        <RecordSheetHost />
        <ServiceWorkerRegistration />
        <EdgeSwipeBack />
        <PullToRefresh />
        {/* Block 48: the one install ask, after something useful happens (R3). */}
        <Suspense fallback={null}><InstallNudge /></Suspense>
        <SiteFooter />
        <BottomTabBar />
        {/* Block 52: one tab_open event per page view under a tab. */}
        <TabOpen />
        {/* Block 55: signed in, one quiet note per ranch day that the app was opened. */}
        <AppOpened />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
