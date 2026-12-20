'use client'

import { useState } from 'react'
import { Card } from '@/app/components/ui/Card'
import { Button } from '@/app/components/ui/Button'
import { COPY_TITLE, COPY_UNDER, COPY_MAKING, COPY_OWNER_ONLY, COPY_JUST_MADE, COPY_NO_SIGNAL, COPY_FAILED, copyMade } from '@/lib/ranch-copy/words'

// ─── Get a copy of your records (Block 71) ────────────────────────────────────
// One quiet row under the ranch's name. A tap asks /api/ranch/copy for the zip
// and hands it to the phone: its share sheet where the phone will take a file
// that way, its own download otherwise. It needs signal and says so; it is
// never queued and never goes near the outbox.
//
// A hand gets no button — a control that could only refuse is the dead end the
// house rules forbid — just the row's name, quiet, and the one line that says
// who can.

type State = { kind: 'idle' } | { kind: 'making' } | { kind: 'said'; line: string }

function nameFrom(res: Response): string {
  return /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'dryline-records.zip'
}

/** The phone's own share sheet, where it will take a file; false when it will not, so the download runs instead. */
async function shared(file: File): Promise<boolean> {
  try {
    if (!window.matchMedia('(pointer: coarse)').matches) return false
    if (typeof navigator.share !== 'function' || !navigator.canShare?.({ files: [file] })) return false
    await navigator.share({ files: [file] })
    return true
  } catch (e) {
    // Closing the sheet is the person's answer; anything else (the tap went stale while the copy was made) falls to the download.
    return e instanceof DOMException && e.name === 'AbortError'
  }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export default function CopyRecordsRow({ owner }: { owner: boolean }) {
  const [state, setState] = useState<State>({ kind: 'idle' })
  const say = (line: string) => setState({ kind: 'said', line })

  async function make() {
    if (state.kind === 'making') return
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { say(COPY_NO_SIGNAL); return }
    setState({ kind: 'making' })
    let res: Response
    try { res = await fetch('/api/ranch/copy', { cache: 'no-store' }) } catch { say(COPY_NO_SIGNAL); return }
    if (res.status === 429) { say(COPY_JUST_MADE); return }
    if (res.status === 403) { say(COPY_OWNER_ONLY); return }
    if (!res.ok) { say(COPY_FAILED); return }
    let blob: Blob
    try { blob = await res.blob() } catch { say(COPY_NO_SIGNAL); return }
    const name = nameFrom(res)
    if (!(await shared(new File([blob], name, { type: 'application/zip' })))) download(blob, name)
    say(copyMade(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })))
  }

  if (!owner) return (
    <Card shadow="none" className="mt-5 px-5 py-4" data-audit="copy-row" data-owner="no">
      <p className="font-dm-sans text-[17px] font-semibold text-secondary-ink" data-audit="copy-title">{COPY_TITLE}</p>
      <p className="mt-1 font-dm-sans text-[16px] text-ink" data-audit="copy-status">{COPY_OWNER_ONLY}</p>
    </Card>
  )

  return (
    <Card shadow="none" className="mt-5 px-5 py-4" data-audit="copy-row" data-owner="yes">
      <Button type="button" variant="secondary" className="w-full" onClick={make} aria-busy={state.kind === 'making'} data-audit="copy-button">
        {state.kind === 'making' ? COPY_MAKING : COPY_TITLE}
      </Button>
      {state.kind === 'said'
        ? <p className="mt-2 font-dm-sans text-[16px] text-ink" role="status" data-audit="copy-status">{state.line}</p>
        : <p className="mt-2 font-dm-sans text-[15px] text-secondary-ink" data-audit="copy-under">{COPY_UNDER}</p>}
    </Card>
  )
}
