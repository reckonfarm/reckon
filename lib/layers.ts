// ─── What is in front of what (Block 75) ──────────────────────────────────────
//
// THE ONE ORDER. Every stacking number in the app is a name from this file, and
// no component sets one of its own: the fast tier reads the source and goes red
// on a bare z-index anywhere under app/. Before this, twenty-four files each
// picked a number, and Weather's drought map — whose parts carry Leaflet's own
// 400 to 1000 — was drawn over the Record sheet at 60.
//
// Lowest to highest. To put something new on the screen, find its row here.
//
//   page content, maps included      no number, and every map is SEALED (below)
//   headers and the tab bar
//   the Record pill
//   the save strip
//   the waiting line
//   Undo                             nothing beside it may cover it: lib/undo says who stands down
//   a page that takes the screen     the full-screen map; its own sheets open over it
//   sheets, with their dimmer        one number for all: the one opened last is in front
//   a menu opened from a sheet
//   the sign-in sheet
//   an alert that must be answered
export const LAYER = {
  // Inside the page: only ever against its own neighbours.
  lifted: 1,
  pageMenu: 10,
  // Over the page.
  header: 20,
  banner: 21,       // the "open this in Safari" line, above the header it sits on
  tabBar: 22,
  recordPill: 30,
  saveStrip: 35,
  waitingLine: 40,
  undo: 45,
  screen: 50,
  gesture: 55,      // the back chevron and "Pull to refresh": pictures of a finger, they take no tap
  sheet: 60,
  sheetMenu: 70,
  signIn: 80,
  alert: 90,
} as const

// ─── The seal ─────────────────────────────────────────────────────────────────
// Leaflet numbers its own parts from 200 to 1000. A map whose box makes no
// stacking context of its own puts those numbers on the PAGE's scale. This class
// on the map's box closes them in: nothing inside — a pane, a control, the
// credit line, a popup, our own buttons on the map — can rise above anything
// outside it. EVERY map's box carries it; globals.css closes Leaflet's own box
// too, so a map somebody forgets still cannot do it with its panes.
export const MAP_SEAL = 'relative isolate'

// Inside a sealed map, and only there. Leaflet: tiles 200, shapes 400, labels
// 650, popups 700, its own controls 800–1000.
export const MAP_LAYER = {
  rainTiles: 450,   // inside Leaflet's own tile pane: over the base picture
  radarTiles: 500,
  hint: 999,
  control: 1000,
  key: 1001,
} as const
