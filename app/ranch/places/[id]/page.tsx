import { REMOVED } from '@/lib/move-line'
import PlaceNameTap from '../PlaceNameTap'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase-server'
import SiteHeader from '@/app/components/SiteHeaderServer'
import { Card } from '@/app/components/ui/Card'
import { EYEBROW } from '@/app/components/ui/Eyebrow'
import { getPlaceHistory } from '@/lib/places/history'
import { listActivity, describeEvent, standingRows, chainWithin } from '@/lib/activity'
import ActivityRowItem, { markerFor } from '@/app/components/ActivityRowItem'
import { fmtDay, fmtTime, dayKey, todayKey } from '@/lib/jobs/format'
import { privateTitle } from '@/lib/private-title'
import PlaceActions from '../PlaceActions'
import RecordHere from '../RecordHere'
import DrawPlace from '../DrawPlace'
import KindSwatch from '@/app/components/KindSwatch'
import EditPlace from '../EditPlace'
import { placeRing, resolveMapCentre } from '@/lib/places/anchor'
import { kindLabel } from '@/lib/places/kinds'
import { childrenSummary } from '@/lib/places/rows'
import HeldRow from '@/app/components/HeldRow'
import ExampleBanner from '@/app/components/ExampleBanner'
import { examplePlace } from '@/lib/example-ranch'

// ─── /ranch/places/[id] (Block 6A · the shape in slice 1) ─────────────────────
// name / type → THE GROUND (its shape on satellite, with acreage, or the offer
// to draw one) → recent rain, work, and stock lines → the full activity here
// (the Block 5 record, filtered) → connected devices. One primary Record here.
// No "cattle currently here": the model holds no lot placement.
//
// The map used to be absent because nothing here would draw one honestly. Now
// a drawn place draws itself, and an undrawn one still says so in words rather
// than showing an empty map.
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return privateTitle(examplePlace(id)?.history.place?.name ?? 'Place')   // Block 49: no ranch table read signed out
  const { data } = await supabase.from('places').select('name').eq('id', id).maybeSingle()
  return privateTitle((data as { name?: string } | null)?.name?.trim() || 'Place')
}

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  // Block 49 (R2): signed out, the place is the example ranch's (by its fixture id); no ranch table is read.
  const ex = user ? null : examplePlace(id)
  if (!user && !ex) notFound()
  const [history, activity, devicesRes] = user ? await Promise.all([
    getPlaceHistory(supabase, id),
    listActivity(supabase, user.id, { place: id }, null).catch(() => null),
    supabase.from('devices').select('id, name, type, last_seen').eq('place_id', id).order('name'),
  ]) : [ex!.history, ex!.activity, { data: [] }]
  if (!history.place) notFound()
  const { place, memory, counts, parent, children } = history
  const inside = childrenSummary(children, kindLabel)
  const ring = placeRing(place.geometry)
  // The example never draws (no user → no DrawPlace below), so its centre is never read.
  const centre = user ? await resolveMapCentre(supabase, user.id, ring ? [ring] : []) : { lat: 0, lng: 0 }
  const rows = activity ? standingRows(activity.rows).slice(0, 10) : []
  const devices = (devicesRes.data ?? []) as { id: string; name: string; type: string; last_seen: string | null }[]

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-6 sm:px-5" data-audit="column">
        {!user && <ExampleBanner />}
        <p className="mb-3 font-dm-sans text-[16px]">
          <Link href="/ranch?tab=ground" className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2">All places</Link>
        </p>
        {/* Correcting what a place IS (057): name, kind, retire. A retired place
            shows only the way back — the route refuses every other edit on one,
            so offering more would be a button that can only fail. */}
        <EditPlace place={{ id: place.id, name: place.name, kind: place.kind, updatedAt: place.updated_at, retiredAt: place.retired_at, parentId: parent?.id ?? null, parentName: parent?.name ?? null, pinned: !!place.pinned_at }}>
        <p className={EYEBROW} data-audit="place-card-kind">{kindLabel(place.kind)}{place.deleted_at ? ` · ${REMOVED}` : place.retired_at ? ' · retired' : ''}</p>
        {/* Block 37: the name IS the control — tap it, type, Done. A place in the trash keeps its name as it is. */}
        <h1 className="mt-1 flex items-center gap-2 type-page-heading text-ink"><KindSwatch kind={place.kind} />{place.retired_at ? place.name : <PlaceNameTap placeId={place.id} name={place.name} className="type-page-heading text-ink" />}</h1>
        {/* Block 7A: where it sits, and what sits in it. The parent is a link
            only when it is live; a parent that is retired or in the trash is
            not a place anyone can open, so it is not named here. */}
        {(parent || inside) && (
          <p className="mt-2 font-dm-sans text-[17px] text-ink" data-audit="place-hierarchy">
            {parent && (
              <span data-audit="place-parent">
                In <Link href={`/ranch/places/${parent.id}`} className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2">{parent.name}</Link>
                <span className="text-secondary-ink"> · {kindLabel(parent.kind).toLowerCase()}</span>
              </span>
            )}
            {parent && inside && <span className="text-secondary-ink"> · </span>}
            {inside && <span data-audit="place-children-count">{parent ? inside : inside[0].toUpperCase() + inside.slice(1)}</span>}
          </p>
        )}

        </EditPlace>

        {!place.retired_at && <div className="mt-4"><RecordHere placeId={place.id} placeName={place.name} /></div>}

        <section className="mt-6" aria-labelledby="place-ground">
          <h2 id="place-ground" className={`${EYEBROW} !text-ink`}>Boundary and acres</h2>
          <div className="mt-2">
            {place.retired_at ? (
              ring
                ? <DrawPlace place={{ id: place.id, name: place.name, kind: place.kind, ring, acres: place.acres }} initialCenter={centre} />
                : <p className="font-dm-sans text-[15px] text-secondary-ink">This place went off the list without a shape drawn.</p>
            ) : !user ? (
              // Block 49: the example ranch has no ground drawn, and drawing is a save — the sign-in sheet's, not the map's.
              <p className="font-dm-sans text-[15px] text-secondary-ink" data-audit="place-no-shape">No shape drawn yet.</p>
            ) : (
              <>
                <DrawPlace
                  place={{ id: place.id, name: place.name, kind: place.kind, ring, acres: place.acres }}
                  initialCenter={centre}
                />
              </>
            )}
          </div>
        </section>

        {children.length > 0 && (
          <section className="mt-6" aria-labelledby="place-inside">
            <h2 id="place-inside" className={`${EYEBROW} !text-ink`}>Inside {place.name}</h2>
            <Card className="mt-2 p-0">
              <ul className="divide-y divide-rule" data-audit="place-children">
                {children.map(c => (
                  <li key={c.id}>
                    {/* Block 13: the same hold as the list. */}
                    <HeldRow label={c.name} openHref={`/ranch/places/${c.id}`} fixHref={`/ranch/places/${c.id}#edit`} del={{ kind: 'place', id: c.id }}>
                    <Link href={`/ranch/places/${c.id}`} className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3 hover:bg-forest-green/[0.03]" data-audit="place-child-row">
                      <span className="font-dm-sans text-[17px] font-semibold text-ink"><KindSwatch kind={c.kind} className="mr-2 align-[-2px]" />{c.name} <span className="font-normal text-secondary-ink">· {kindLabel(c.kind)}</span></span>
                      <span aria-hidden className="shrink-0 font-dm-sans text-[17px] text-secondary-ink">→</span>
                    </Link>
                    </HeldRow>
                  </li>
                ))}
              </ul>
            </Card>
          </section>
        )}

        <section className="mt-6" aria-labelledby="place-recent">
          <h2 id="place-recent" className={`${EYEBROW} !text-ink`}>Recorded here</h2>
          <Card className="mt-2 p-4 sm:p-5">
            {memory.length === 0 ? (
              <p className="font-dm-sans text-[17px] text-ink">Nothing recorded here yet.</p>
            ) : (
              <ul className="space-y-2">
                {memory.map(m => (
                  <li key={m.kind} className="font-dm-sans text-[17px] leading-snug text-forest-green">
                    <span className="text-ink">{m.label}:</span> <Link href={`/ranch/activity/${m.eventId}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2">{m.answer}</Link>
                  </li>
                ))}
              </ul>
            )}
            {counts.entries > 0 && counts.sinceIso && (
              <p className="mt-3 font-dm-sans text-[16px] text-ink">
                <Link href={`/ranch/activity?place=${place.id}`} className="inline-flex min-h-[48px] items-center font-semibold text-brand underline underline-offset-2" data-audit="place-entries-link">
                  View {counts.entries} {counts.entries === 1 ? 'entry' : 'entries'} · since {fmtDay(counts.sinceIso)} →
                </Link>
              </p>
            )}
            <div className="mt-2"><PlaceActions placeId={place.id} placeName={place.name} memory={memory} /></div>
          </Card>
        </section>

        {rows.length > 0 && (
          <details className="mt-6 group" data-audit="place-activity-fold">
            <summary className={`${EYEBROW} !text-ink flex min-h-[48px] cursor-pointer list-none items-center justify-between`}>Activity here <span aria-hidden className="font-normal text-secondary-ink group-open:hidden">Show</span><span aria-hidden className="hidden font-normal text-secondary-ink group-open:inline">Hide</span></summary>
            <Card className="mt-2 p-0">
              <ol className="divide-y divide-rule" data-audit="place-activity">
                {/* Operational (6B): what stands here, a correction marked, what it replaced one tap away. */}
                {rows.map(r => <ActivityRowItem key={r.id} id={r.id} who={activity!.names.person(r.user_id)} line={describeEvent(r, activity!.names)} when={dayKey(r.ts) === todayKey() ? fmtTime(r.ts) : fmtDay(r.ts)} marker={markerFor(r)} chain={chainWithin(activity!.rows, r, activity!.names)} />)}
              </ol>
            </Card>
            {(activity?.nextCursor || (activity?.rows.length ?? 0) > rows.length) && (
              <p className="mt-2"><Link href={`/ranch/activity?place=${place.id}`} className="inline-flex min-h-[48px] items-center font-dm-sans text-[16px] font-semibold text-brand underline underline-offset-2">All activity here →</Link></p>
            )}
          </details>
        )}

        {devices.length > 0 && (
          <details className="mt-6 group" data-audit="place-devices-fold">
            <summary className={`${EYEBROW} !text-ink flex min-h-[48px] cursor-pointer list-none items-center justify-between`}>Connected devices <span aria-hidden className="font-normal text-secondary-ink group-open:hidden">Show</span><span aria-hidden className="hidden font-normal text-secondary-ink group-open:inline">Hide</span></summary>
            <Card className="mt-2 p-0">
              <ul className="divide-y divide-rule">
                {devices.map(d => (
                  <li key={d.id}>
                    {/* Block 13: a device here is held like a device anywhere. */}
                    <HeldRow label={d.name} openHref={`/ranch/devices#${d.id}`} fixHref={`/ranch/devices#fix-${d.id}`} del={{ kind: 'device', id: d.id }}>
                    <Link href={`/ranch/devices#${d.id}`} className="flex min-h-[56px] items-center justify-between gap-3 px-4 py-3" data-audit="place-device-row">
                      <span className="font-dm-sans text-[17px] text-ink">{d.name} <span className="text-secondary-ink">· {kindLabel(d.type)}</span></span>
                      <span className="font-dm-sans text-[15px] text-secondary-ink">{d.last_seen ? `Last collected ${fmtDay(d.last_seen)}` : 'Waiting for collection'}</span>
                    </Link>
                    </HeldRow>
                  </li>
                ))}
              </ul>
            </Card>
          </details>
        )}
      </main>
    </>
  )
}
