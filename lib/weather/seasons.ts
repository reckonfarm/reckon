// ─── PK'S DATES AND NUMBERS (Block 64, Dec 16 2026) ──────────────────────────
// PK: change them here. This is the only place they are written.
//
// A line under "This week on my ground" is in season or it is not on the page.
// Dates are month-day, both ends included, on the ranch's own day. A span may
// run over New Year (Nov 1 – Mar 31).

export type SeasonKey = 'haying' | 'spraying' | 'frost' | 'winter'

export const SEASONS: Record<SeasonKey, [from: string, to: string][]> = {
  haying:   [['05-15', '10-15']],
  spraying: [['04-15', '10-15']],
  frost:    [['04-01', '06-15'], ['08-15', '10-31']],
  winter:   [['11-01', '03-31']],   // Ice, Cold and Snow
}

/** A night at or below this makes an ice morning — water to chop. °F. */
export const ICE_NIGHT_F = 20
/** A day that never gets above this is a no-thaw day. °F. */
export const NO_THAW_F = 32

// ─────────────────────────────────────────────────────────────────────────────

/** `day` is the ranch's own day, 'YYYY-MM-DD'. */
export function inSeason(key: SeasonKey, day: string): boolean {
  const md = day.slice(5, 10)
  return SEASONS[key].some(([from, to]) => from <= to ? md >= from && md <= to : md >= from || md <= to)
}

/**
 * The day it is where the forecast is for. NWS stamps every period in the
 * place's own clock ("2026-12-16T13:00:00-07:00"), so that offset is the
 * ranch's; with no forecast in hand the ranch timezone stands in.
 */
export function ranchDay(nowMs: number, stampedLocal: string | null | undefined, fallbackTz: string): string {
  const m = /([+-])(\d{2}):(\d{2})$/.exec(stampedLocal ?? '')
  if (m) {
    const offMin = (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3]))
    return new Date(nowMs + offMin * 60_000).toISOString().slice(0, 10)
  }
  return new Date(nowMs).toLocaleDateString('en-CA', { timeZone: fallbackTz })
}
