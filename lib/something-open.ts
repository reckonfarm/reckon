// ─── Is something already open? (Block 57A) ──────────────────────────────────
// One sheet at a time, and a sheet he opened is never replaced. Anything that
// would open a sheet for a reason other than his own tap on it — an answer
// that arrives late, like the phone's first fix after Locate — asks this
// first, and stands down when the screen already belongs to something: any
// sheet (every one is the one BottomSheet, an aria-modal dialog), or work that
// owns the screen without being a sheet (a drop, a ride, naming a place),
// which marks itself with data-owns-screen.
export function somethingOpen(): boolean {
  return typeof document !== 'undefined' && !!document.querySelector('[role="dialog"][aria-modal="true"], [data-owns-screen]')
}
