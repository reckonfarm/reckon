'use client'

import { isSignInRequired } from '@/lib/sign-in-sheet'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import PlaceMapLoader from '@/app/ranch/places/PlaceMapLoader'
import RecordHere from '@/app/ranch/places/RecordHere'
import SaveStatus from '@/app/dashboard/components/SaveStatus'
import { enqueue, newEventId } from '@/lib/outbox'
import { openLogIt } from '@/app/dashboard/components/LogIt'
import type { LatLng } from '@/lib/places/geo'
import { placeAt } from '@/lib/places/here'
import { somethingOpen } from '@/lib/something-open'
import { canHoldPlaces, kindCounts, kindLabel } from '@/lib/places/kinds'
import { CAPTURE_INSIDE_EVENT } from '@/lib/places/capture-event'
import BottomSheet from '@/app/components/BottomSheet'
import KindSwatch from '@/app/components/KindSwatch'
import { fmtAcres } from '@/lib/places/geo'
import type { RanchMap } from '@/lib/ranch-map'
import type { Change } from '@/lib/since'
import { centreOf } from '@/lib/places/geo'
import { attention, brand } from '@/lib/brand-colors'
import { fmtDay, fmtTime } from '@/lib/jobs/format'

// ─── Block 26: the ranch map on Today — the picture, its key, and one sheet ──
// No words on the map. The key is the bunches' own names in their colours; a
// place the map cannot draw (no shape, no position — nothing is invented) is a
// chip too, and every chip and every shape opens the SAME sheet.
const days = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000))
const ago = (iso: string) => { const d = days(iso); return d === 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago` }

// Block 29 — "3 changes" steps the map through what changed since you checked:
// each step frames the place, says what happened, who made it and when it was
// MADE, and a move draws one straight line from where they were to where they
// went. It lives in the card's own DOM, never over the map. Reviewed clears
// "new"; a bunch with no recorded place is not a change — it is a problem
// that stays, in the colour reserved for one, until a move resolves it.
export default function RanchMapClient({ map, changes = [], total = 0, newest = null, todayCount = 0 }: { map: RanchMap; changes?: Change[]; total?: number; newest?: string | null; todayCount?: number }) {
  const [openId, setOpenId] = useState<string | null>(null)
  // Picked from the key (or the list below), the map frames that place: a name
  // cannot point at ground the way a finger on the shape already has.
  const [focus, setFocus] = useState<{ id: string; n: number } | null>(null)
  const [step, setStep] = useState<number | null>(null)
  const centre = (id: string | null) => { const r = id ? map.places.find(p => p.id === id)?.ring : null; return r ? centreOf(r) : null }
  const current = step == null ? null : changes[step] ?? null
  const lineFor = (c: Change | null) => { if (!c || c.kind !== 'move') return null; const from = centre(c.fromPlaceId), to = centre(c.toPlaceId); const colour = map.places.find(p => p.id === c.toPlaceId)?.bunches[0]?.color ?? brand; return from && to ? { from, to, color: colour } : null }
  const goTo = (i: number) => { const c = changes[i]; setStep(i); if (c?.placeId && map.places.some(p => p.id === c.placeId && p.ring)) setFocus(f => ({ id: c.placeId!, n: (f?.n ?? 0) + 1 })) }
  const pick = (id: string) => { setFocus(f => ({ id, n: (f?.n ?? 0) + 1 })); setOpenId(id) }
  const open = map.places.find(p => p.id === openId) ?? null

  // Block 26c: an occupied place carries its label (head · bunch name) and, when
  // a move landed there in the last few minutes, one settle of its outline.
  // "Moments ago" is judged once, when the map lands, so the settle plays once.
  const [landedAt] = useState(() => Date.now())
  const placedCount = map.places.reduce((n, p) => n + p.bunches.length, 0)
  // Block 42 (ruling 5): Locate names the pasture you are standing in and opens it.
  // Session 2 (PK): the map keeps its own Locate — that tap is the product — and
  // loses the sentence under it; where you are is Record's line now.
  // Block 57A: this runs ONCE per tap on Locate (the map spends the tap on the
  // first fix after it) — never on a fix alone, which is what kept re-opening
  // this sheet over Record. The answer is the SMALLEST place he stands in, from
  // the one function every surface reads; the place around it is context. And
  // if he opened something while the phone was still finding him, it stands.
  const [here, setHere] = useState<{ id: string; parentId: string | null } | null>(null)
  const locate = (p: LatLng, accuracyM?: number) => {
    const hit = placeAt(p, accuracyM, map.places)
    setHere(hit ? { id: hit.place.id, parentId: hit.parent?.id ?? null } : null)
    if (hit && !somethingOpen()) setOpenId(hit.place.id)
  }
  const isHere = !!open && here?.id === open.id
  const around = isHere && here?.parentId ? map.places.find(p => p.id === here.parentId) ?? null : null
  const shapes = useMemo(() => map.places.filter(p => p.ring).map(p => {
    const b = p.bunches[0]
    const fresh = !!b?.since?.ts && landedAt - new Date(b.since.ts).getTime() < 3 * 60_000
    return { id: p.id, ring: p.ring!, kind: p.kind, name: p.name, ...(b ? { labelColor: b.color, label: `${b.head.toLocaleString('en-US')} · ${b.name}`, pulse: fresh } : {}) }
  }), [map.places, landedAt])
  const kinds = useMemo(() => kindCounts(map.places.map(p => p.kind)), [map.places])
  const undrawn = map.places.filter(p => !p.ring)

  return (
    <section className="mb-6" data-audit="ranch-map" aria-label="Ranch map">
      {shapes.length > 0 && (
        <PlaceMapLoader shapes={shapes} initialCenter={map.centre} height="40vh" overview onPlaceTap={setOpenId} focus={focus} line={lineFor(current)} onLocate={locate} selectedId={openId ?? current?.placeId ?? null} kinds={kinds} />
      )}
      {/* Block 39: what is live now, in one line — never a list. */}
      <p className="mt-2 font-dm-sans text-[16px] text-ink" data-audit="ranch-map-line">{placedCount} {placedCount === 1 ? 'bunch' : 'bunches'} placed · {todayCount} {todayCount === 1 ? 'entry' : 'entries'} today</p>
      {/* Block 29: the changes, stepped. Under the map, in words. */}
      {total > 0 && (
        <div className="mt-2 rounded-xl border border-rule bg-surface px-4 py-3" data-audit="changes-stepper" data-total={total} data-step={step == null ? '' : step + 1}>
          <div className="flex items-center justify-between gap-3">
            <p className="font-dm-sans text-[17px] font-semibold text-ink" data-audit="changes-summary">{total} {total === 1 ? 'change' : 'changes'}{step != null ? ` · ${step + 1} of ${changes.length}` : ''}</p>
            <div className="flex gap-2">
              {step != null && step > 0 && <button type="button" onClick={() => goTo(step - 1)} className="min-h-[48px] rounded-lg border border-control-border px-3 font-dm-sans text-[16px] font-semibold text-forest-green" data-audit="changes-prev">Previous</button>}
              {(step == null || step < changes.length - 1) && <button type="button" onClick={() => goTo(step == null ? 0 : step + 1)} className="min-h-[48px] rounded-lg bg-forest-green px-4 font-dm-sans text-[16px] font-semibold text-cream" data-audit="changes-next">{step == null ? 'Show me' : 'Next'}</button>}
            </div>
          </div>
          {current && (
            <div className="mt-2" data-audit="changes-step" data-change={current.id}>
              <p className="font-dm-sans text-[17px] text-ink"><span className="font-semibold">{current.who}</span> {current.line}</p>
              <p className="mt-0.5 font-dm-sans text-[15px] text-secondary-ink" data-audit="changes-made">
                made {fmtDay(current.madeAt)} {fmtTime(current.madeAt)}
                {!current.placeId || !map.places.some(p => p.id === current.placeId && p.ring) ? <span data-audit="changes-no-ground"> · no ground to show</span> : null}
                {' · '}<Link href={`/ranch/activity/${current.id}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2">open</Link>
              </p>
            </div>
          )}
          {total > changes.length && <Link href="/ranch/activity" className="mt-1 inline-flex min-h-[48px] items-center font-dm-sans text-[15px] font-semibold text-brand underline underline-offset-2" data-audit="changes-view-all">View all {total} →</Link>}
        </div>
      )}

      {/* Block 26c: the labels are on the map, so nothing is keyed twice. Below
          it sit only the things the map cannot draw: a place with no shape,
          and — never missing — the bunches with no recorded place, each a tap
          to record where they are. */}
      {(undrawn.length > 0 || map.unplaced.length > 0) && (
        <div className="mt-2 flex flex-col gap-2">
          {undrawn.length > 0 && (
            <ul className="flex flex-wrap gap-2" data-audit="ranch-map-key">
              {undrawn.map(p => (
                <li key={p.id}>
                  <button type="button" onClick={() => pick(p.id)} className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-dashed border-control-border bg-surface px-3 font-dm-sans text-[16px] text-ink" data-audit="ranch-map-undrawn-chip">{p.name}</button>
                </li>
              ))}
            </ul>
          )}
          {map.unplaced.length > 0 && (
            <div className="flex flex-wrap items-center gap-2" data-audit="ranch-map-unplaced">
              <span className="font-dm-sans text-[14px] font-medium uppercase tracking-wide text-secondary-ink">Unplaced</span>
              {map.unplaced.map(b => (
                <button key={b.lotId} type="button" onClick={() => openLogIt({ type: 'cattle_moved', lot: b.lotId })} className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border px-3 font-dm-sans text-[16px] font-semibold text-ink" style={{ borderColor: attention }} data-audit="ranch-map-unplaced-bunch" data-lot={b.lotId} data-problem="unplaced">
                  {/* Block 29: a problem, in the colour reserved for one — it stays until a move resolves it. */}
                  <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-sm" style={{ background: attention }} />{b.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* The shapes are paint on a canvas: a screen reader and a keyboard cannot
          reach them. Every drawn place is a real button here, out of sight, into
          the same sheet — and it frames the map as the key does. */}
      {shapes.length > 0 && (
        <ul className="sr-only" data-audit="ranch-map-places">
          {map.places.filter(p => p.ring).map(p => (
            <li key={p.id}><button type="button" onClick={() => pick(p.id)} data-audit="ranch-map-place-button" data-place={p.id}>{p.name}</button></li>
          ))}
        </ul>
      )}

      {open && (
        <BottomSheet open onClose={() => setOpenId(null)} label={open.name} audit="ranch-map-sheet">
            <p className="font-fraunces text-[22px] font-semibold leading-tight text-ink">
              <KindSwatch kind={open.kind} className="mr-2" />
              <Link href={`/ranch/places/${open.id}`} className="inline-flex min-h-[48px] items-center underline-offset-2 hover:underline" data-audit="sheet-place">{open.name}</Link>
              <span className="ml-2 font-dm-sans text-[16px] font-normal text-secondary-ink" data-audit="sheet-kind">{kindLabel(open.kind)}</span>
              {isHere && <span className="ml-2 font-dm-sans text-[16px] font-normal text-forest-green" data-audit="sheet-here">you&rsquo;re here</span>}
              {around && <span className="ml-2 font-dm-sans text-[16px] font-normal text-secondary-ink" data-audit="sheet-in" data-parent={around.id}>in {around.name}</span>}
              {fmtAcres(open.acres) && <span className="ml-2 font-dm-sans text-[16px] font-normal text-secondary-ink" data-audit="sheet-acres">{fmtAcres(open.acres)}</span>}
            </p>
            {/* Block 57A: standing here, the two things he can always do come first. */}
            {isHere && (
              <div className="mt-3 flex flex-col gap-2" data-audit="sheet-here-actions">
                <div onClick={() => setOpenId(null)}><RecordHere placeId={open.id} placeName={open.name} /></div>
                <NewPlaceHere kind={open.kind} placeId={open.id} around={around ? { id: around.id, name: around.name, kind: around.kind } : null} onGo={() => setOpenId(null)} />
              </div>
            )}
            {/* Block 42: count cattle INTO this pasture — the tally, with this place as where they are going. */}
            <Link href={`/ranch/tally?to=${open.id}`} className="mt-3 inline-flex min-h-[52px] w-full items-center justify-center rounded-lg bg-forest-green px-4 font-dm-sans text-[17px] font-semibold text-white" data-audit="sheet-count-in">Count cattle in</Link>
            {open.bunches.map(b => (
              <div key={b.id} className="mt-3" data-audit="sheet-bunch">
                <p className="flex items-center gap-2 font-dm-sans text-[17px] font-semibold text-ink">
                  <span aria-hidden className="h-4 w-4 shrink-0 rounded-sm" style={{ background: b.color }} />{b.label}
                </p>
                {/* Days here exist only when a move backs the date. No move, no number. */}
                {/* Block 30: "Moved in <date> · seen <age> by <name>". The move is the
                    date and the link; a sighting says someone laid eyes on them
                    here since — a feeding never counts, and seeing never moves. */}
                {b.since && (
                  <p className="mt-0.5 font-dm-sans text-[16px] text-ink" data-audit="sheet-days">
                    <Link href={`/ranch/activity/${b.since.eventId}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2" data-audit="sheet-move"><span className="font-semibold">Moved in {fmtDay(b.since.ts)}</span></Link>
                    <span className="text-secondary-ink"> · {days(b.since.ts) === 0 ? 'today' : `${days(b.since.ts)} ${days(b.since.ts) === 1 ? 'day' : 'days'} here`}</span>
                    {b.seen && <span data-audit="sheet-seen"> · seen <Link href={`/ranch/activity/${b.seen.eventId}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2">{ago(b.seen.ts)}</Link> by {b.seen.by}</span>}
                  </p>
                )}
                {!b.since && b.seen && <p className="mt-0.5 font-dm-sans text-[16px] text-ink" data-audit="sheet-seen">seen <Link href={`/ranch/activity/${b.seen.eventId}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2">{ago(b.seen.ts)}</Link> by {b.seen.by}</p>}
                <div className="flex flex-wrap items-end gap-2">
                  {/* Block 33 (ruling 2): tap the bunch, tap Feed, the number, Record — the sheet takes this bunch and its place. */}
                  <button type="button" onClick={e => { e.stopPropagation(); setOpenId(null); openLogIt({ type: 'hay_fed', lot: b.id }) }} className="mt-2 inline-flex min-h-[48px] items-center rounded-lg bg-forest-green px-4 font-dm-sans text-[16px] font-semibold text-white hover:bg-forest-green/90" data-audit="sheet-feed" data-lot={b.id}>Feed</button>
                  <SeenHere lotId={b.id} label={b.label} placeId={open.id} placeName={open.name} />
                </div>
              </div>
            ))}
            {open.latest && (
              <p className="mt-3 font-dm-sans text-[16px] text-ink" data-audit="sheet-latest">
                {open.latest.id ? <Link href={`/ranch/activity/${open.latest.id}`} className="inline-flex min-h-[48px] items-center underline underline-offset-2">{open.latest.line}</Link> : open.latest.line}
                <span className="text-secondary-ink"> · {ago(open.latest.ts)}</span>
              </p>
            )}
            {!isHere && <div className="mt-4" onClick={() => setOpenId(null)}><RecordHere placeId={open.id} placeName={open.name} /></div>}
        </BottomSheet>
      )}
    </section>
  )
}

// ─── Block 57A: New place here ───────────────────────────────────────────────
// Opens place capture (the same one Record → Place opens, further down this
// page) with the place he stands in as the suggested parent. Where the kind
// table says nothing sits inside this kind — a gate, a tank, a stack — the tap
// says so in one line and offers the one control that helps: the place around
// it, or a place on its own. Never a dead button.
function NewPlaceHere({ kind, placeId, around, onGo }: { kind: string; placeId: string; around: { id: string; name: string; kind: string } | null; onGo: () => void }) {
  const [refused, setRefused] = useState(false)
  const go = (parentId: string | null) => { onGo(); window.dispatchEvent(new CustomEvent(CAPTURE_INSIDE_EVENT, { detail: parentId })) }
  const instead = around && canHoldPlaces(around.kind) ? around : null
  const word = kindLabel(kind).toLowerCase()
  const big = 'inline-flex min-h-[56px] w-full items-center justify-center rounded-lg border border-forest-green/30 bg-surface px-4 font-dm-sans text-[17px] font-semibold text-forest-green'
  if (refused) return (
    <div data-audit="sheet-new-place-refused">
      <p className="font-dm-sans text-[16px] text-ink">{/^[aeiou]/.test(word) ? 'An' : 'A'} {word} can&rsquo;t have a place inside it.</p>
      <button type="button" onClick={() => go(instead?.id ?? null)} className={`mt-2 ${big}`} data-audit="sheet-new-place-instead">{instead ? `New place in ${instead.name}` : 'New place on its own'}</button>
    </div>
  )
  return <button type="button" onClick={() => (canHoldPlaces(kind) ? go(placeId) : setRefused(true))} className={big} data-audit="sheet-new-place">New place here</button>
}

// ─── Block 30: Seen here — one tap, one record ───────────────────────────────
// Records that THIS bunch was seen at THIS place, by this person, now. It goes
// through the outbox like every record, with the same ten seconds to take it
// back, and it never touches where the bunch is — only a move does that.
function SeenHere({ lotId, label, placeId, placeName }: { lotId: string; label: string; placeId: string; placeName: string }) {
  const [madeId, setMadeId] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const tap = () => {
    try {
      const id = newEventId()
      enqueue({ id, type: 'bunch_seen', herd_lot_id: lotId, place_id: placeId }, `Seen ${label} at ${placeName}`, 10_000)
      setMadeId(id)
    } catch (e) { if (!isSignInRequired(e)) setFull(true) }
  }
  return (
    <div className="mt-2" onClick={e => e.stopPropagation()}>
      {full ? (
        <p className="font-dm-sans text-[16px] text-ink" data-audit="seen-here-full">This phone is full, so nothing was saved. Free some space on the phone, then tap again.</p>
      ) : madeId ? (
        <SaveStatus itemId={madeId} />
      ) : (
        <button type="button" onClick={tap} className="inline-flex min-h-[48px] items-center rounded-lg border border-forest-green/30 bg-surface px-4 font-dm-sans text-[16px] font-semibold text-forest-green" data-audit="seen-here" data-lot={lotId}>Seen here</button>
      )}
    </div>
  )
}
