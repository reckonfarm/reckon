'use client'

import { useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import BottomSheet from './BottomSheet'

// ─── "Tell PK" — in words, on every signed-in screen (Block 56A) ─────────────
// The words "Tell PK" sit in the header beside Account at every width. They
// open a sheet with one box and one button. Send posts their words with the
// screen they were looking at — its path, its address and the text painted on
// it — and PK gets it by email the same minute.
//
// It never opens by itself, never nudges, never badges.
//
// Nothing here is a record: it does not queue and it does not retry itself
// (sending when signal returns is Block 56B's). What it does keep is the
// WORDS: whatever is in the box is written to this phone as it is typed, so a
// failed send, a closed sheet or a change of screen loses nothing — the words
// are in the box the next time the sheet opens. A send that lands clears them.

type State = 'idle' | 'sending' | 'sent' | 'failed'

/** This phone's unsent words. In lib/private-state's PRIVATE_KEYS: one person's, cleared at sign-out. */
export const TELL_PK_DRAFT_KEY = 'dryline_tell_pk_draft_v1'
const readDraft = (): string => { try { return localStorage.getItem(TELL_PK_DRAFT_KEY) ?? '' } catch { return '' } }
const writeDraft = (words: string) => { try { if (words) localStorage.setItem(TELL_PK_DRAFT_KEY, words); else localStorage.removeItem(TELL_PK_DRAFT_KEY) } catch { /* private mode: the words still live while the sheet is open */ } }

export default function TellPK() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [words, setWords] = useState('')
  const [state, setState] = useState<State>('idle')
  const box = useRef<HTMLTextAreaElement>(null)

  function type(next: string) { setWords(next); writeDraft(next) }

  async function send() {
    const message = words.trim()
    if (state === 'sending') return
    if (!message) { box.current?.focus(); return }   // nothing to send yet: the tap puts him in the box
    setState('sending')
    // What they were looking at: the painted text of the screen behind the sheet, as far as the sheet.
    const main = document.querySelector('main') as HTMLElement | null
    const screen_text = (main?.innerText ?? document.body.innerText).replace(/\n{3,}/g, '\n\n').slice(0, 4000)
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, page_path: pathname, url: location.href, screen_text, screen_width: innerWidth, standalone: matchMedia('(display-mode: standalone)').matches }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setState('sent')
      type('')
      setTimeout(() => { setOpen(false); setState('idle') }, 1800)
    } catch {
      setState('failed')
    }
  }

  return (
    <>
      <button
        type="button"
        // Every open starts from what this phone holds — typed on any screen, sent or not.
        onClick={() => { setWords(readDraft()); setState(s => (s === 'failed' ? 'failed' : 'idle')); setOpen(true) }}
        className="inline-flex min-h-[48px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-2 font-dm-sans text-[16px] font-semibold text-forest-green underline underline-offset-4 hover:bg-forest-green/5 transition-colors sm:px-3"
        data-audit="tell-pk"
      >
        Tell PK
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} label="Tell PK" panelAudit="tell-pk-sheet">
        <div className="space-y-4 px-5 pb-6 pt-2">
          <p className="font-fraunces text-[22px] font-semibold leading-tight text-ink" data-audit="tell-pk-title">Tell PK</p>
          <textarea
            ref={box}
            value={words}
            onChange={e => type(e.target.value)}
            rows={4}
            aria-label="Tell PK"
            placeholder="What do you want, or what went wrong?"
            className="w-full rounded-xl border border-forest-green/20 bg-white px-4 py-3 font-dm-sans text-[17px] text-ink placeholder:text-secondary-ink/70 focus:border-forest-green focus:outline-none"
            data-audit="tell-pk-words"
            readOnly={state === 'sending' || state === 'sent'}
          />
          {state === 'sent' && <p className="font-dm-sans text-[17px] font-semibold text-forest-green" role="status" data-audit="tell-pk-sent">Sent. PK will read it.</p>}
          {state === 'failed' && <p className="font-dm-sans text-[16px] text-rust" role="alert" data-audit="tell-pk-failed">Couldn&rsquo;t send. Your words are still here — tap Send again when you have signal.</p>}
          {state !== 'sent' && (
            <button
              type="button"
              onClick={send}
              aria-disabled={state === 'sending'}
              className="w-full min-h-[56px] rounded-xl bg-forest-green font-dm-sans text-[18px] font-semibold text-cream"
              data-audit="tell-pk-send"
            >
              {state === 'sending' ? 'Sending…' : 'Send to PK'}
            </button>
          )}
        </div>
      </BottomSheet>
    </>
  )
}
