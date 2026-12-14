// ─── Which place is a point in? (Block 57A) ──────────────────────────────────
//
// ONE function decides, and every surface reads it: the ranch map's Locate
// card, Record's "here" line, and the Where a form pre-fills. Before this
// there were two copies of "the first place whose outline holds the point",
// and first is an accident of list order — standing in a stack yard inside a
// 150-acre field, the app named the field.
//
// The answer is the SMALLEST place he is standing in:
//   · every place whose outline holds the point is a candidate;
//   · a place too small to stand "in" — a dropped stack, a tank, a gate, kept
//     as a few-metre square — is a candidate when he is within the phone's
//     stated accuracy of it, because the phone cannot tell the difference;
//   · the smallest by area wins, so a small place always beats the ground
//     around it.
// The parent is context, never the answer: the place it was recorded inside,
// or — when none was recorded — the next-smallest outline that holds the point.
//
// Pure: no I/O, no clock. Safe in a client bundle.

import { distToSegment } from '@/lib/jobs/boundary'
import { pointInPolygon, polygonAreaM2, projectXY, type LatLng } from './geo'

/** A place this small is a point on the ground: nearness counts, not only being inside. */
export const POINT_PLACE_M2 = 500
/** However vague the fix, a point place is never claimed from farther off than this. */
export const POINT_REACH_M = 30

export interface HereCandidate { id: string; ring: LatLng[] | null; parentId?: string | null }

export function placeAt<T extends HereCandidate>(p: LatLng, accuracyM: number | null | undefined, places: readonly T[]): { place: T; parent: T | null } | null {
  const reach = Math.min(POINT_REACH_M, Math.max(0, accuracyM ?? 0))
  const hits: { place: T; area: number; inside: boolean; dist: number }[] = []
  for (const place of places) {
    if (!place.ring || place.ring.length < 3) continue
    const [pt, ...ring] = projectXY([p, ...place.ring], p.lat)
    const inside = pointInPolygon(pt, ring)
    const area = polygonAreaM2(place.ring)
    if (inside) { hits.push({ place, area, inside, dist: 0 }); continue }
    if (area > POINT_PLACE_M2 || reach <= 0) continue
    let dist = Infinity
    for (let i = 0; i < ring.length; i++) dist = Math.min(dist, distToSegment(pt, ring[i], ring[(i + 1) % ring.length]))
    if (dist <= reach) hits.push({ place, area, inside, dist })
  }
  if (hits.length === 0) return null
  hits.sort((a, b) => a.area - b.area || a.dist - b.dist)
  const place = hits[0].place
  const recorded = place.parentId ? places.find(x => x.id === place.parentId) ?? null : null
  const around = hits.find(h => h.inside && h.place.id !== place.id && h.area > hits[0].area)?.place ?? null
  return { place, parent: recorded ?? around }
}
