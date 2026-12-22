import { createClient } from '@/lib/supabase-server'
import SiteHeader from '@/app/components/SiteHeaderServer'
import LedgerStamp from '@/app/components/LedgerStamp'
import { ledgerThrough } from '@/lib/ledger-through'
import { privateTitle } from '@/lib/private-title'
import { ranchView } from '@/lib/ranch-view'
import { getRanchLots, lotPurposeSupported } from '@/lib/herd-lots'
import { readFollowed } from '@/lib/herd-follow'
import { lastWorkByLot, whereByLot } from '@/lib/ranch-summary'
import { countsByLot } from '@/lib/cattle/count-reads'
import { listActivity, entriesToday } from '@/lib/activity'
import { listWork } from '@/lib/jobs/work'
import { placeRows } from '@/lib/places/rows'
import { fmtAcres } from '@/lib/places/geo'
import { kindLabel } from '@/lib/places/kinds'
import RanchView from './RanchView'
import HerdForm from './cattle/HerdForm'
import KindSwatch from '@/app/components/KindSwatch'
import PlacesByKind from './places/PlacesByKind'
import ActivityGroups from './activity/ActivityGroups'
import Link from 'next/link'
import { Suspense } from 'react'
import RanchMapCard, { RanchMapHold } from '@/app/dashboard/components/RanchMapCard'
import SinceYouWereHere from '@/app/dashboard/components/SinceYouWereHere'
import DeviceAttention from '@/app/dashboard/components/DeviceAttention'
import { resolveMapCentre } from '@/lib/places/anchor'
import CapturePlace from './places/CapturePlace'
import DrawPlace from './places/DrawPlace'
import RecordHere from './places/RecordHere'
import DevicesList from './devices/DevicesList'
import LitOnHash from '@/app/components/LitOnHash'
import ExampleBanner from '@/app/components/ExampleBanner'
import { exampleRanch, exampleView, exampleActivityPage, exampleLastWork, exampleTodayCount } from '@/lib/example-ranch'

// ─── /ranch — the Ranch view (Block 47; replaces the hub of Block 12) ─────────
// One page, read at a glance: head, bales on hand with days of feed left, rain
// this season against normal — each a tap that opens what is beneath it. Under
// them Cattle, Ground and The record as tabs; you never leave the page. Every
// number is traceable to records; one that cannot be honestly derived is not
// painted. Acres by kind live under Ground and feed used this season under the
// hay number: reference, not status.
//
// Block 52: what came off Today lives here. The ranch map (with its changes
// and the day's weather strip) leads Ground; "since you last checked" leads The
// record, with the doors to Hay and to machine work under it; a device that
// missed a check-in is said at the top, and only then.
export const dynamic = 'force-dynamic'
export const generateMetadata = () => privateTitle('Ranch')

export default async function RanchPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // Block 49 (R2): signed out, the Ranch view is the Dry Creek example — the
  // same page from the committed fixture, with no ranch table read.
  if (!user) return <ExampleRanchPage tab={tab} />
  // Block 32: what this render read — taken before the reads below start.
  const through = await ledgerThrough(supabase)
  const [view, lots, todayCount, recordPage, work, rows] = await Promise.all([
    ranchView(supabase, user.id),
    getRanchLots(supabase, user.id).catch(() => []),
    entriesToday(supabase).catch(() => 0),
    listActivity(supabase, user.id, {}, null).catch(() => null),
    listWork(supabase, { limit: 60 }).catch(() => []),
    placeRows(supabase).catch(() => ({ live: [], retired: [] })),
  ])
  const [lastWork, where, purposeSupported, followed, counts] = await Promise.all([
    lastWorkByLot(supabase, lots.map(l => l.id)).catch(() => ({})),
    whereByLot(supabase, lots).catch(() => ({})),
    lotPurposeSupported(supabase).catch(() => false),
    readFollowed(supabase, user.id).catch(() => [] as string[]),
    countsByLot(supabase, lots.map(l => l.id), { names: true }).catch(() => ({})),   // Block 68: each bunch's counts and calf tallies
  ])
  // Session 3b: the Ground tab IS the places page — the map, the ways to mark
  // ground, and the devices, which are at places. The separate pages went.
  const drawn = rows.live.filter(r => r.ring)
  const centre = await resolveMapCentre(supabase, user.id, drawn.map(r => r.ring!)).catch(() => null)
  // Block 52: the door to machine work stands for any ranch a machine has ever
  // worked on. Work is this season's page; with nothing this season the door
  // opens the machines' whole record instead, so last summer's sessions are
  // never more than two taps from Ranch.
  const olderWork = work.length === 0 ? await listWork(supabase, { limit: 1, since: null }).catch(() => []) : []
  const workHref = work.length > 0 ? '/ranch/work' : olderWork.length > 0 ? '/ranch/activity?source=machine' : null
  const oldestTs = recordPage?.rows[recordPage.rows.length - 1]?.ts ?? null
  const workRows = work.filter(w => !recordPage?.nextCursor || (oldestTs != null && w.startedAt >= oldestTs))

  const GROUPS: [string, string, string[]][] = [['pastures', 'Pastures', ['pasture']], ['fields', 'Fields', ['field']], ['yards', 'Yards', ['yard', 'stackyard', 'stack']], ['points', 'Points', ['gate', 'tank']]]
  const known = new Set(GROUPS.flatMap(g => g[2]))
  const row = (r: { id: string; name: string; kind: string; acres: number | null }) => ({ id: r.id, name: r.name, kind: r.kind, acres: r.acres })
  const groups = [
    ...GROUPS.map(([key, label, kinds]) => ({ key, label, rows: rows.live.filter(r => kinds.includes(r.kind)).map(row) })),
    { key: 'other', label: 'Other', rows: rows.live.filter(r => !known.has(r.kind)).map(row) },
    { key: 'off', label: 'Off the list', rows: rows.retired.map(row) },
  ]

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        <LedgerStamp through={through} />
        <LitOnHash prefix="place-" />
        <h1 className="type-page-heading text-ink">Ranch</h1>
        {/* Only when a device has a known check-in and missed it; nothing is held for it. */}
        <Suspense fallback={null}><div className="mt-2 empty:hidden"><DeviceAttention /></div></Suspense>
        <RanchView
          initialTab={tab === 'ground' ? 'ground' : tab === 'record' ? 'record' : 'cattle'}
          view={view}
          todayCount={todayCount}
          cattle={(
            <div data-audit="ranch-cattle">
              <HerdForm initialLots={lots} lastWork={lastWork} where={where} counts={counts} purposeSupported={purposeSupported} followed={followed} />
            </div>
          )}
          ground={(
            <div data-audit="ranch-ground">
              {/* Block 52: the ranch map from Today — bunches on their ground, a tap for
                  the place, the changes since you checked, the day's weather under
                  it. It draws every shape the plain map here drew, so it replaces it.
                  Its own boundary: nothing else on Ground waits for it. */}
              {rows.live.length > 0 && (
                <div data-audit="places-map">
                  <Suspense fallback={<RanchMapHold />}><RanchMapCard /></Suspense>
                </div>
              )}
              {view.acresByKind.length > 0 && (
                <ul className="divide-y divide-forest-green/10 rounded-xl border border-forest-green/10 bg-white px-4" data-audit="acres-by-kind">
                  {view.acresByKind.map(a => <li key={a.kind} className="flex justify-between py-2 font-dm-sans text-[16px] text-ink"><span className="flex items-center gap-2"><KindSwatch kind={a.kind} />{kindLabel(a.kind)} · {a.places} {a.places === 1 ? 'place' : 'places'}</span><span className="tabular-nums font-semibold">{fmtAcres(a.acres)}</span></li>)}
                </ul>
              )}
              <div className="mt-4"><PlacesByKind groups={groups} /></div>
              {centre && (
                <div className="mt-4 space-y-3">
                  <div id="capture" />
                  <CapturePlace initialCenter={centre} otherShapes={drawn.map(r => ({ id: r.id, ring: r.ring!, kind: r.kind, name: r.name }))} />
                  <DrawPlace initialCenter={centre} otherShapes={drawn.map(r => ({ id: r.id, ring: r.ring!, kind: r.kind, name: r.name }))} />
                  <RecordHere />
                </div>
              )}
              <DevicesList supabase={supabase} />
            </div>
          )}
          record={(
            <div data-audit="ranch-today">
              {/* Block 52: what the crew recorded since you last checked, from Today. */}
              <Suspense fallback={null}><div className="mb-3 empty:hidden" data-audit="ranch-since"><SinceYouWereHere /></div></Suspense>
              {recordPage && recordPage.rows.length > 0 ? <ActivityGroups page={recordPage} workRows={workRows} audit="ranch-record-list" /> : <p className="font-dm-sans text-[17px] text-ink" data-audit="ranch-quiet">Nothing recorded yet.</p>}
              {/* The doors. Hay and machine work have pages of their own; machine
                  work shows only for a ranch with sessions behind it. */}
              <p className="mt-3 flex flex-wrap gap-x-6 font-dm-sans text-[16px]">
                <Link href="/ranch/activity" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2" data-audit="ranch-activity-link">The whole record →</Link>
                <Link href="/ranch/hay" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2" data-audit="ranch-hay-link">Hay →</Link>
                {workHref && <Link href={workHref} className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2" data-audit="ranch-work-link">Machine work →</Link>}
              </p>
            </div>
          )}
        />
      </main>
    </>
  )
}

function ExampleRanchPage({ tab }: { tab?: string }) {
  const ex = exampleRanch()
  const view = exampleView()
  const recordPage = exampleActivityPage()
  const lastWork = exampleLastWork()
  const GROUPS: [string, string, string[]][] = [['pastures', 'Pastures', ['pasture']], ['fields', 'Fields', ['field']], ['yards', 'Yards', ['yard', 'stackyard', 'stack']], ['points', 'Points', ['gate', 'tank']]]
  const known = new Set(GROUPS.flatMap(g => g[2]))
  const row = (r: { id: string; name: string; kind: string; acres: number | null }) => ({ id: r.id, name: r.name, kind: r.kind, acres: r.acres })
  const groups = [
    ...GROUPS.map(([key, label, kinds]) => ({ key, label, rows: ex.places.filter(r => kinds.includes(r.kind)).map(row) })),
    { key: 'other', label: 'Other', rows: ex.places.filter(r => !known.has(r.kind)).map(row) },
    { key: 'off', label: 'Off the list', rows: [] as ReturnType<typeof row>[] },
  ]
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        <ExampleBanner />
        <LitOnHash prefix="place-" />
        <h1 className="type-page-heading text-ink">Ranch</h1>
        <RanchView
          initialTab={tab === 'ground' ? 'ground' : tab === 'record' ? 'record' : 'cattle'}
          view={view}
          todayCount={exampleTodayCount()}
          cattle={(
            <div data-audit="ranch-cattle">
              <HerdForm initialLots={ex.lots} lastWork={lastWork} where={{}} purposeSupported followed={[]} />
            </div>
          )}
          ground={(
            <div data-audit="ranch-ground">
              <div className="mt-4"><PlacesByKind groups={groups} /></div>
              <div className="mt-4"><RecordHere /></div>
            </div>
          )}
          record={(
            <div data-audit="ranch-today">
              {recordPage.rows.length > 0 ? <ActivityGroups page={recordPage} workRows={[]} audit="ranch-record-list" /> : <p className="font-dm-sans text-[17px] text-ink" data-audit="ranch-quiet">Nothing recorded yet.</p>}
              <p className="mt-3 font-dm-sans text-[16px]"><Link href="/ranch/activity" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2" data-audit="ranch-activity-link">The whole record →</Link></p>
            </div>
          )}
        />
      </main>
    </>
  )
}
