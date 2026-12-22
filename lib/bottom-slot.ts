// ─── The slot above the tab bar (Block 75) ────────────────────────────────────
// The save strip and the waiting line are drawn in one slot, and the Record pill
// used to share it: the strip, once in front, took the tap meant for Record, and the
// waiting line lay over the pill all day out of signal. Whatever is in the slot now
// says how tall it is, the pill stands above it, and the page keeps that much more
// room at its end. One number, on the document: --slot (read in globals.css and
// RecordFab). An Undo needs nothing here — the pill leaves the screen for it.
const heights = new Map<string, number>()

function say(): void {
  const tallest = Math.max(0, ...heights.values())
  document.documentElement.style.setProperty('--slot', `${Math.ceil(tallest)}px`)
}

/** A ref for the box in the slot. Make it once, outside the component. */
export function slotRef(id: string): (el: HTMLElement | null) => (() => void) | undefined {
  return el => {
    if (!el) return undefined
    const seen = new ResizeObserver(() => { heights.set(id, el.getBoundingClientRect().height); say() })
    seen.observe(el)
    return () => { seen.disconnect(); heights.delete(id); say() }
  }
}
