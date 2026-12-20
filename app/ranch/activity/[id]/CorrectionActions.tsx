'use client'

import { requireSignIn } from '@/lib/sign-in-sheet'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { navigateTo } from '@/lib/standalone-nav'
import { newEventId } from '@/lib/outbox'
import { LIMITS, WATER_STATES, WATER_WORDS, waterLine } from '@/lib/manual-log'
import { WORKINGS, WORKING_WORDS } from '@/lib/cattle/counts'
import { warning } from '@/lib/brand-colors'
import { forgetSynced } from '@/lib/outbox'
import { deleteWithUndo, callDelete, restoreFromTrash } from '@/lib/undo'
import { Select } from '@/app/components/ui/Field'
import RowActions from '@/app/components/RowActions'
import type { ReactNode } from 'react'

// ─── Correct this entry · Void this entry (Block 5B, rebuilt Block 6 · 6A) ────
// From an event that currently stands. A correction is a crossed-out number on
// paper: the draft starts as the WHOLE original — every value, every stored
// reference — and the save sends only what changed (a field-level patch; the
// server keeps everything else). Three rules the Sept 8 audit wrote:
//   · The form holds until the lot and place names resolve. A slow option
//     load never rewrites a stored id; the id is the draft, the list only
//     names it.
//   · A reference the ranch's lists no longer name is UNRESOLVED, shown as
//     such, and kept. It is not permission to clear the field.
//   · The only path to "no lot" / "no place" is the explicit Clear action.
//   · The reason is part of the record: a new reason alone is a correction.
// Saving posts ONE superseding row (client-minted id, so a retry never lands
// twice) and lands on the new entry, which shows both values, who changed it,
// when, and the reason. The original stays where it was, marked. A void asks
// only why.

interface Option { id: string; name: string; retired?: boolean }
type Options = { state: 'loading' } | { state: 'ready'; places: Option[]; lots: Option[] } | { state: 'failed' }
export interface Editable {
  id: string
  type: string
  ts: string                 // ISO work time
  values: Record<string, unknown>
  reason?: string | null     // the reason this entry (itself a correction) carries — a new reason alone is a correction
  line?: string              // Block 25: the entry as the page already reads it — a move names its bunch here too
}

const REF_KEYS = ['herd_lot_id', 'place_id', 'from_place_id', 'to_place_id'] as const
// The entry in its own words for the undo strip: "Fed 4 bales", "Rain 0.35 in".
function labelFor(e: Editable): string {
  const v = e.values
  switch (e.type) {
    case 'hay_fed': return `Fed ${String(v.bales ?? '?')} bales`
    case 'rain': return `Rain ${String(v.inches ?? '?')} in`
    case 'bales_stacked': return `Stacked ${String(v.count ?? '?')} bales`
    case 'hay_inventory': return `Counted ${String(v.bales ?? '?')} bales`
    case 'cattle_moved': return e.line ?? `Moved ${String(v.head ?? '?')} head`
    case 'cattle_worked': return `${String(v.what ?? 'Worked')} ${String(v.head ?? '?')} head`
    case 'cattle_counted': return `Counted ${String(v.counted ?? '?')} head`
    case 'note': return 'Note'                       // Block 60
    case 'water_check': return e.line ?? waterLine(v.state)
    case 'calves_counted': return e.line ?? 'Calves counted'   // Block 68
    default: return e.type.replace(/_/g, ' ')
  }
}
type RefKey = typeof REF_KEYS[number]
const NUM_KEYS = ['bales', 'inches', 'count', 'head', 'counted', 'cows', 'heifer_calves', 'steer_calves'] as const
type NumKey = typeof NUM_KEYS[number]
type Draft = Record<RefKey | NumKey | 'what' | 'as_of' | 'date' | 'time' | 'reason' | 'note' | 'state' | 'working', string>

const inputCls = 'mt-1 block w-full min-h-[48px] rounded-lg border border-control-border bg-surface px-3 font-dm-sans text-[17px] text-ink disabled:opacity-70'
const labelCls = 'block font-dm-sans text-[14px] font-medium text-secondary-ink'
const hintCls = 'mt-1 font-dm-sans text-[14px] text-secondary-ink'
const clearCls = 'mt-1 inline-flex min-h-[48px] items-center rounded-lg border border-control-border bg-surface px-3 font-dm-sans text-[14px] font-semibold text-ink'

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? String(v) : '')

// Work time as the phone's local date + time fields (America/Denver is the
// ranch; the phone is on the ranch). Only sent when one of them changed, so an
// untouched work time keeps its seconds.
function localParts(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}

function fromOriginal(event: Editable): Draft {
  const v = event.values, t = localParts(event.ts)
  return {
    bales: num(v.bales), inches: num(v.inches), count: num(v.count), head: num(v.head), counted: num(v.counted),
    cows: num(v.cows), heifer_calves: num(v.heifer_calves), steer_calves: num(v.steer_calves), working: str(v.working),
    what: str(v.what), as_of: str(v.as_of), note: str(v.note), state: str(v.state),
    herd_lot_id: str(v.herd_lot_id), place_id: str(v.place_id), from_place_id: str(v.from_place_id), to_place_id: str(v.to_place_id),
    date: t.date, time: t.time, reason: '',
  }
}

export default function CorrectionActions({ event, children }: { event: Editable; children?: ReactNode }) {
  const router = useRouter()
  const [mode, setMode] = useState<'idle' | 'correct' | 'void' | 'delete'>('idle')
  // 7D: what deleting THIS entry would do, asked before the sheet can say it.
  // Loaded when the sheet opens, never guessed on the client — the answer
  // depends on whether another member has read the ledger since it landed.
  // Block 13: no plan, no confirm. Delete is one tap; the strip's Undo is the safety.
  const [draft, setDraft] = useState<Draft>(() => fromOriginal(event))
  // Block 12 (12.3): a row held for Edit or Delete arrives here with the mode
  // in the hash, so the person lands in the form rather than on the page.
  useEffect(() => {
    const h = typeof window !== 'undefined' ? window.location.hash : ''
    if (h === '#correct') setMode('correct')
    else if (h === '#delete') setMode('delete')
  }, [])

  const [options, setOptions] = useState<Options>({ state: 'loading' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [clientId] = useState(() => newEventId())
  const v = event.values
  const initial = localParts(event.ts)
  const set = (k: keyof Draft, value: string) => setDraft(d => ({ ...d, [k]: value }))


  useEffect(() => {
    if (mode !== 'correct') return
    let cancelled = false
    setOptions({ state: 'loading' })
    fetch('/api/activity/options').then(r => (r.ok ? r.json() : null))
      .then((j: { places?: Option[]; lots?: Option[] } | null) => { if (!cancelled) setOptions(j ? { state: 'ready', places: j.places ?? [], lots: j.lots ?? [] } : { state: 'failed' }) })
      .catch(() => { if (!cancelled) setOptions({ state: 'failed' }) })
    return () => { cancelled = true }
  }, [mode])

  // The patch: only the keys whose draft differs from the original. A cleared
  // reference is an explicit null; an untouched one is not in the body at all.
  function patch(): Record<string, unknown> {
    const p: Record<string, unknown> = {}
    const numKey = (k: NumKey) => { if (draft[k] !== '' && Number(draft[k]) !== v[k]) p[k] = Number(draft[k]) }
    const refKey = (k: RefKey) => { if (draft[k] !== str(v[k])) p[k] = draft[k] || null }
    switch (event.type) {
      case 'hay_fed': numKey('bales'); refKey('herd_lot_id'); refKey('place_id'); break
      case 'rain': numKey('inches'); refKey('place_id'); break
      case 'bales_stacked': numKey('count'); refKey('place_id'); break
      case 'hay_inventory': numKey('bales'); if (draft.as_of && draft.as_of !== str(v.as_of)) p.as_of = draft.as_of; refKey('place_id'); break
      case 'cattle_moved': numKey('head'); refKey('herd_lot_id'); refKey('from_place_id'); refKey('to_place_id'); break
      case 'cattle_worked': numKey('head'); if (draft.what.trim() && draft.what !== str(v.what)) p.what = draft.what; refKey('herd_lot_id'); refKey('place_id'); break
      case 'cattle_counted': numKey('counted'); refKey('herd_lot_id'); refKey('place_id'); break
      // Block 68: a calf tally — the working, and the three numbers. Cows may be cleared (they are optional); the calves may not.
      case 'calves_counted':
        if (draft.working && draft.working !== str(v.working)) p.working = draft.working
        if (draft.cows === '' ? v.cows != null : Number(draft.cows) !== v.cows) p.cows = draft.cows === '' ? null : Number(draft.cows)
        numKey('heifer_calves'); numKey('steer_calves'); refKey('herd_lot_id'); refKey('place_id'); break
      // Block 60: a note's words may change but never go blank; a water check's short note may be cleared.
      case 'note': if (draft.note.trim() && draft.note.trim() !== str(v.note)) p.note = draft.note.trim(); refKey('herd_lot_id'); refKey('place_id'); break
      case 'water_check': if (draft.state !== str(v.state)) p.state = draft.state; if (draft.note.trim() !== str(v.note)) p.note = draft.note.trim(); refKey('place_id'); break
    }
    if (draft.date && draft.time && (draft.date !== initial.date || draft.time !== initial.time)) p.ts = new Date(`${draft.date}T${draft.time}:00`).toISOString()
    return p
  }

  async function remove() {
    setError(null); setBusy(true)
    const label = labelFor(event)
    const r = await deleteWithUndo({
      label,
      run: () => callDelete(`/api/activity/${event.id}/delete`, { method: 'DELETE' }),
      undo: restoreFromTrash('events', event.id),
      after: `/ranch/activity/${event.id}`,
    })
    if (!r.ok) { setError(r.error); setBusy(false); setMode('idle'); return }
    // Block 11 (P0): the receipt for a deleted entry is a lie the moment the
    // delete lands — it quotes a balance that no longer holds and offers to
    // open a row that is gone. It goes with the entry.
    forgetSynced(event.id)
    // Gone from here, so there is nothing to return to; the strip's Undo
    // brings the entry and this page back.
    router.push('/ranch/activity')
    router.refresh()
  }

  // Block 13: a row held for Delete, or the page's own Delete, deletes NOW.
  useEffect(() => {
    if (mode !== 'delete') return
    const t = setTimeout(() => { void remove() }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode])

  async function submit(kind: 'correct' | 'void') {
    setError(null)
    const body: Record<string, unknown> = { id: clientId, reason: draft.reason, created_at: new Date().toISOString() }   // Block 27: made now, on this phone
    if (kind === 'correct') {
      const p = patch()
      if (Object.keys(p).length === 0 && draft.reason.trim() === (event.reason ?? '').trim()) { setError('Nothing changed — change a value, the time, or the reason; or cancel.'); return }
      Object.assign(body, p)
    }
    if (requireSignIn()) return
    setBusy(true)
    try {
      const res = await fetch(`/api/activity/${event.id}/${kind}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({})) as { event?: { id: string }; error?: string }
      if (!res.ok || !json.event) { setError(json.error ?? `Could not save (${res.status})`); setBusy(false); return }
      // Same for a correction or a void: the old receipt describes an entry
      // that no longer stands, and the new one supersedes it.
      forgetSynced(event.id)
      navigateTo(router, `/ranch/activity/${json.event.id}?saved=1`)
    } catch {
      setError('No signal — nothing changed.'); setBusy(false)
    }
  }

  // A stored reference, named by the list once it loads. The stored id is the
  // draft from the first render; the list only labels it. While the names load
  // the control is held; if they never come, the id stays as recorded.
  const refSelect = (key: RefKey, label: string, kind: 'lot' | 'place') => {
    const word = kind === 'lot' ? 'bunch' : 'place'
    const stored = str(v[key]), value = draft[key]
    const list = options.state === 'ready' ? (kind === 'lot' ? options.lots : options.places) : []
    const resolved = list.find(o => o.id === value)
    const unresolved = options.state === 'ready' && value !== '' && !resolved
    const held = options.state !== 'ready'
    return (
      <div key={key}>
        <label className={labelCls}>{label}
          <Select name={key} value={value} disabled={held} onChange={e => set(key, e.target.value)} className={inputCls} data-audit={`correction-${key}`} data-resolved={unresolved ? 'no' : resolved ? 'yes' : 'pending'}>
            {held && value !== '' && <option value={value}>{options.state === 'loading' ? `Loading ${kind} names…` : `Stored ${kind} (names unavailable)`}</option>}
            {unresolved && <option value={value}>Unresolved {kind} · {value.slice(0, 8)}</option>}
            {(value === '' || held) && <option value="">No {kind}</option>}
            {!held && list.map(o => <option key={o.id} value={o.id}>{o.name}{o.retired ? ' · off the list' : ''}</option>)}
          </Select>
        </label>
        {unresolved && <p className={hintCls} data-audit={`correction-unresolved-${key}`}>This {word} isn&apos;t on the ranch&apos;s list now (removed or renamed). It stays on the entry unless you clear it.</p>}
        {resolved?.retired && <p className={hintCls}>This {word} is off the list now. It stays on the entry unless you clear it.</p>}
        {value === '' && stored !== '' && <p className={hintCls} data-audit={`correction-cleared-${key}`}>Cleared — the correction will carry no {word}.</p>}
        {value !== '' && !held && <button type="button" onClick={() => set(key, '')} className={clearCls} data-audit={`correction-clear-${key}`}>Clear {word}</button>}
      </div>
    )
  }

  // Block 46: one gesture everywhere — the entry's card is held for Fix and
  // Delete, like every row on every list. No buttons under it.
  if (mode === 'idle') {
    return (
      <RowActions links={{ label: event.line ?? 'This entry', fix: { onSelect: () => setMode('correct') }, del: { onSelect: () => setMode('delete') } }}>
        {children}
      </RowActions>
    )
  }

  // Block 13: while the delete runs there is nothing to confirm and nothing to
  // show — the strip says "Deleted · Undo" the moment it lands.
  if (mode === 'delete') {
    return <>{children}{error ? <p role="alert" className="mt-5 font-dm-sans text-[16px] font-semibold" style={{ color: warning }} data-audit="delete-error">{error}</p> : null}</>
  }

  const holding = mode === 'correct' && options.state === 'loading'
  const numInput = (key: NumKey, label: string, lim: { min: number; max: number }, extra: Record<string, string> = {}) => (
    <label className={labelCls}>{label}<input name={key} type="number" min={lim.min} max={lim.max} value={draft[key]} onChange={e => set(key, e.target.value)} className={inputCls} required {...extra} /></label>
  )

  return (
    <>
    {children}
    <form className="mt-5 rounded-xl border border-rule bg-surface p-4" onSubmit={e => { e.preventDefault(); void submit(mode as 'correct' | 'void') }} data-audit={`${mode}-form`}>
      <p className="font-dm-sans text-[17px] font-semibold text-ink">{mode === 'correct' ? 'What was it really?' : 'Void this entry?'}</p>
      {mode === 'correct' && (
        <p className={hintCls} role="status" data-audit="correction-options" data-state={options.state}>
          {options.state === 'loading' ? 'Loading bunch and place names…' : options.state === 'failed' ? 'Bunch and place names couldn’t load — those stay as recorded. You can still correct the other values.' : ''}
        </p>
      )}
      {mode === 'correct' && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {event.type === 'hay_fed' && numInput('bales', 'Bales', LIMITS.bales, { inputMode: 'numeric' })}
          {event.type === 'hay_fed' && refSelect('herd_lot_id', 'Fed to', 'lot')}
          {event.type === 'rain' && numInput('inches', 'Inches', LIMITS.inches, { inputMode: 'decimal', step: '0.01' })}
          {event.type === 'bales_stacked' && numInput('count', 'Bales stacked', LIMITS.count, { inputMode: 'numeric' })}
          {event.type === 'hay_inventory' && numInput('bales', 'Bales on hand', LIMITS.onHand, { inputMode: 'numeric' })}
          {event.type === 'hay_inventory' && <label className={labelCls}>Counted as of<input name="as_of" type="date" value={draft.as_of} onChange={e => set('as_of', e.target.value)} className={inputCls} required /></label>}
          {(event.type === 'cattle_moved' || event.type === 'cattle_worked') && numInput('head', 'Head', LIMITS.head, { inputMode: 'numeric' })}
          {event.type === 'cattle_counted' && numInput('counted', 'Counted (head)', LIMITS.counted, { inputMode: 'numeric' })}
          {event.type === 'calves_counted' && <label className={labelCls}>Which working?
            <Select name="working" value={draft.working} onChange={e => set('working', e.target.value)} className={inputCls} data-audit="correction-working">
              {WORKINGS.map(w => <option key={w} value={w}>{WORKING_WORDS[w]}</option>)}
            </Select>
          </label>}
          {event.type === 'calves_counted' && <label className={labelCls}>Cows<input name="cows" type="number" inputMode="numeric" min={LIMITS.counted.min} max={LIMITS.counted.max} value={draft.cows} onChange={e => set('cows', e.target.value)} className={inputCls} /></label>}
          {event.type === 'calves_counted' && numInput('heifer_calves', 'Heifer calves', LIMITS.calves, { inputMode: 'numeric' })}
          {event.type === 'calves_counted' && numInput('steer_calves', 'Steer calves', LIMITS.calves, { inputMode: 'numeric' })}
          {(event.type === 'cattle_moved' || event.type === 'cattle_worked' || event.type === 'cattle_counted' || event.type === 'calves_counted') && refSelect('herd_lot_id', 'Bunch', 'lot')}
          {event.type === 'cattle_worked' && <label className={labelCls}>What was done<input name="what" type="text" maxLength={LIMITS.what.maxLen} value={draft.what} onChange={e => set('what', e.target.value)} className={inputCls} required /></label>}
          {event.type === 'note' && <label className={`${labelCls} sm:col-span-2`}>Note<textarea name="note" rows={3} maxLength={LIMITS.note.maxLen} value={draft.note} onChange={e => set('note', e.target.value)} className={`${inputCls} py-2`} required data-audit="correction-note" /></label>}
          {event.type === 'note' && refSelect('herd_lot_id', 'Bunch', 'lot')}
          {event.type === 'water_check' && <label className={labelCls}>Water
            <Select name="state" value={draft.state} onChange={e => set('state', e.target.value)} className={inputCls} data-audit="correction-state">
              {WATER_STATES.map(st => <option key={st} value={st}>{WATER_WORDS[st]}</option>)}
            </Select>
          </label>}
          {event.type === 'water_check' && <label className={labelCls}>Note<input name="note" type="text" maxLength={LIMITS.waterNote.maxLen} value={draft.note} onChange={e => set('note', e.target.value)} className={inputCls} data-audit="correction-note" /></label>}
          {event.type === 'cattle_moved' ? (<>{refSelect('from_place_id', 'From', 'place')}{refSelect('to_place_id', 'To', 'place')}</>) : refSelect('place_id', 'Place', 'place')}
          <label className={labelCls}>Work date<input name="date" type="date" value={draft.date} onChange={e => set('date', e.target.value)} className={inputCls} required /></label>
          <label className={labelCls}>Work time<input name="time" type="time" value={draft.time} onChange={e => set('time', e.target.value)} className={inputCls} required /></label>
        </div>
      )}
      <label className={`${labelCls} mt-3`}>{mode === 'correct' ? 'What changed, and why' : 'Why'}
        <input name="reason" type="text" maxLength={500} value={draft.reason} onChange={e => set('reason', e.target.value)} placeholder={mode === 'correct' ? 'e.g. was 4, typed 6' : 'e.g. logged on the wrong ranch'} className={inputCls} data-audit="correction-reason" />
      </label>
      {error && <p className="mt-3 font-dm-sans text-[16px] font-semibold text-rust" role="alert" data-audit="correction-error">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" disabled={busy || holding} className="inline-flex min-h-[48px] items-center rounded-lg bg-brand px-4 font-dm-sans text-[16px] font-semibold text-on-brand disabled:opacity-60" data-audit="correction-save">{busy ? 'Saving…' : holding ? 'Loading names…' : mode === 'correct' ? 'Save correction' : 'Void it'}</button>
        <button type="button" disabled={busy} onClick={() => { setMode('idle'); setError(null); setDraft(fromOriginal(event)) }} className="inline-flex min-h-[48px] items-center rounded-lg border border-control-border bg-surface px-4 font-dm-sans text-[16px] font-semibold text-ink">Cancel</button>
      </div>
    </form>
    </>
  )
}
