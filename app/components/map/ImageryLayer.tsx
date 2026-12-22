'use client'
import { useEffect, useRef } from 'react'
import { TileLayer } from 'react-leaflet'
import { BASEMAPS, IMAGERY_KEY_MISSING, IMAGERY_KEY_MISSING_LINE, type Basemap } from '@/lib/map-basemaps'

// ─── The tile layer every map uses (Block 26, Block 63) ──────────────────────
// One place decides what happens when there is no picture to draw:
//   · NO KEY on this build → no tile layer at all, satellite or street. Never
//     a keyless endpoint, never OpenStreetMap's servers. The map says so in
//     one line (KeyMissingLine, or the caller's own IMAGERY_KEY_MISSING_LINE).
//   · TILES FAIL (no signal) → the layer stays, the map's ground is plain, and
//     the caller is told so it can style its shapes for plain ground. Shapes
//     and taps never depended on a tile.
// "Plain" is called when tiles have failed and NONE has loaded — one slow tile
// on one bar is not a dead map — and called off again the moment one paints.
// onSettled is for a caller that waits on the base before saying it is ready:
// called once every visible tile is in, and at once when there is no layer.
export default function ImageryLayer({ basemap, onPlain, onSettled }: { basemap: Basemap; onPlain?: (plain: boolean) => void; onSettled?: () => void }) {
  const tiles = BASEMAPS[basemap]
  const noLayer = IMAGERY_KEY_MISSING
  const loaded = useRef(0), failed = useRef(0)
  useEffect(() => { loaded.current = 0; failed.current = 0; onPlain?.(noLayer); if (noLayer) onSettled?.() }, [basemap, noLayer, onPlain, onSettled])
  if (noLayer) return null
  return (
    <TileLayer
      key={basemap}
      url={tiles.url}
      attribution={tiles.attribution}
      maxNativeZoom={tiles.maxNativeZoom}
      maxZoom={tiles.maxZoom}
      tileSize={tiles.tileSize ?? 256}
      zoomOffset={tiles.zoomOffset ?? 0}
      eventHandlers={{
        load: () => onSettled?.(),
        tileload: () => { loaded.current += 1; if (loaded.current === 1) onPlain?.(false) },
        tileerror: () => { failed.current += 1; if (loaded.current === 0 && failed.current >= 2) onPlain?.(true) },
      }}
    />
  )
}

/** The one line a map shows when this build has no map key. Nothing when it has one. */
export function KeyMissingLine({ className = 'mt-2', style }: { className?: string; style?: React.CSSProperties }) {
  if (!IMAGERY_KEY_MISSING) return null
  return <p className={`${className} font-dm-sans text-[15px] text-ink`} style={style} data-audit="imagery-key-missing">{IMAGERY_KEY_MISSING_LINE}</p>
}
