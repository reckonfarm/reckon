'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import BottomSheet from '@/app/components/BottomSheet'
import { requireSignIn } from '@/lib/sign-in-sheet'

// ─── The barn, one quiet line (Block 65) ─────────────────────────────────────
// barn · sale date · how old, under the bunches it prices. Tapping the line is
// how the barn is changed, and the only place it is: the list of barns lives
// in the sheet behind this tap. A person who cannot change it (signed out, or
// no home county) reads the same line as plain words — never a control that
// does nothing.

export interface BarnOption { slug: string; name: string; town: string; miles: number }

export default function BarnLine({ barn, on, when, old, scope = null, options, current, canChange }: {
  barn: string
  on: string            // "Dec 10"
  when: string          // "6 days ago"
  old: boolean          // past eight days: the age is said in words nobody can miss
  scope?: string | null // "Regional reference — Billings, MT · ~901 mi", when the barn is beyond the local radius
  options: BarnOption[]
  current: string | null
  canChange: boolean
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)

  const line = (
    <span className="min-w-0 font-dm-sans text-[16px] text-secondary-ink" data-audit="barn-line-text">
      <span className="text-ink">{scope ?? barn}</span> · {on} · <span className={old ? 'font-semibold text-amber-900' : ''} data-audit="barn-age" data-old={old ? 'true' : 'false'}>{when}{old ? ' · an old report' : ''}</span>
    </span>
  )

  const save = async (slug: string | null) => {
    if (busy != null) return
    setBusy(slug ?? ''); setFailed(false)
    try {
      const res = await fetch('/api/operation-profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sell_barn_slug: slug }) })
      if (!res.ok) throw new Error(String(res.status))
      setOpen(false)
      router.refresh()
    } catch {
      setFailed(true)
    } finally {
      setBusy(null)
    }
  }

  if (!canChange || options.length === 0) {
    return <p className="flex min-h-[48px] items-center" data-audit="barn-line" data-can-change="false">{line}</p>
  }
  return (
    <>
      <button type="button" onClick={() => { if (!requireSignIn()) setOpen(true) }} aria-haspopup="dialog"
        className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left" data-audit="barn-line" data-can-change="true">
        {line}
        <span className="shrink-0 font-dm-sans text-[16px] font-semibold text-brand">Change</span>
      </button>
      {open && (
        <BottomSheet open onClose={() => setOpen(false)} label="Where I sell" panelAudit="barn-sheet">
          <div className="px-4 pb-6">
            <h2 className="font-dm-sans text-[17px] font-semibold text-ink">Where I sell</h2>
            {failed && <p role="alert" className="mt-1 font-dm-sans text-[17px] font-semibold text-rust" data-audit="barn-failed">Couldn&apos;t send</p>}
            <ul className="mt-2 divide-y divide-rule">
              {[{ slug: '', name: 'Nearest barn with a sale', town: '', miles: -1 }, ...options].map(o => {
                const on = (current ?? '') === o.slug
                return (
                  <li key={o.slug || 'nearest'}>
                    <button type="button" role="radio" aria-checked={on} disabled={busy != null} onClick={() => void save(o.slug || null)}
                      className="flex min-h-[56px] w-full items-center justify-between gap-3 text-left font-dm-sans text-[17px] text-ink" data-audit="barn-option" data-slug={o.slug} data-on={on ? 'true' : 'false'}>
                      <span className="min-w-0">
                        <span className="block font-semibold">{o.name}</span>
                        {o.town && <span className="block text-[15px] text-secondary-ink">{o.town} · ~{o.miles.toLocaleString('en-US')} mi</span>}
                      </span>
                      <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${on ? 'border-forest-green bg-forest-green text-white' : 'border-control-border text-transparent'}`}>✓</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </BottomSheet>
      )}
    </>
  )
}
