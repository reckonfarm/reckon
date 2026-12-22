'use client'

import { MAP_LAYER, MAP_SEAL } from '@/lib/layers'
import { useEffect, useMemo, useRef, useState } from 'react'
import { MapContainer, GeoJSON, useMap, CircleMarker, Popup } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { FeatureCollection } from 'geojson'
import { LAYERS, radarTileUrl, type VectorLayer, type RadarLayer, type RasterLayer, type LayerRuntime } from './layers'
import ImageryLayer, { KeyMissingLine } from '@/app/components/map/ImageryLayer'
import { timeoutSignal } from '@/lib/external-fetch'
import { warning, forestGreen, cream, rust } from '@/lib/brand-colors'

// alerts stays REGISTERED (its data + LayerRuntime endpoint flow normally) but is NOT a
// toggle tab (inToggle:false) — it renders only as the radar overlay. Resolve its static
// registry def once; the county-dynamic endpoint is passed in per render.
const ALERTS_LAYER: VectorLayer | null =
  (LAYERS.find((l): l is VectorLayer => l.id === 'alerts' && l.type === 'vector')) ?? null

// ─── Regional map — registry-driven (layer-platform STEP 1) ────────────────────
// Renders the active layer GENERICALLY from the registry (./layers.ts). After the North
// Star v3 §6 collapse only USDM is visible (radar + the precip/outlook rasters are
// parked via inToggle:false in layers.ts — defs, proxies, and the renderers below all
// intact), so the toggle grid renders nothing. Un-parking a layer = deleting its
// inToggle line; adding a registry layer = +1 definition + 1 proxy route, 0 changes here.

const CONUS: [number, number] = [39.5, -98.5]
// Degraded/error text color — the semantic "warning" role (lib/brand-colors), distinct
// from brand rust. Inline because it lands in a Leaflet-overlay style={{}}, not a class.

function fmtEpoch(ms: number): string {
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

// Defensive HTML-escape for popup text (NWS event/headline is plain text, but escape so
// no upstream content can inject markup into the Leaflet popup).
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c))
}

// Per-endpoint cache so toggling away to an outlook image and back doesn't re-fetch /
// re-flash the (national, county-independent) vector data. Keyed by endpoint.
const layerCache = new Map<string, { geo: FeatureCollection; asOfMs: number | null }>()

export interface RegionalMapClientProps {
  center:      [number, number] | null
  countyLabel: string
  // Selected county FIPS (5-char zero-padded, matches the grid's GEOID) — highlights that
  // county in the base grid. Optional: national/no-county view passes none → uniform grid.
  fips?:       string
  // Per-layer, county-dynamic extras keyed by layer id (e.g. USDM's static-image fallback).
  runtime?:    Record<string, LayerRuntime>
  // The signed-in user's OWN GROUND (S4): places from the ranch ledger, fetched
  // server-side via the user-scoped SSR client and threaded in as props. Absent
  // (undefined/null) = signed out or not fetched → the public map is unchanged.
  // Not a registry layer on purpose: the registry is for chooseable DATA layers;
  // places are the user's ground, present whenever they exist.
  ownGround?:  OwnGround | null
}

export interface OwnPlace {
  id:       string
  name:     string
  kind:     string   // 'field' | 'tank' | 'stackyard' | …
  geometry: unknown  // GeoJSON from places.geometry jsonb — validated before drawing
}

export interface OwnDevice {
  id:          string
  name:        string
  battery_pct: number | null
  last_seen:   string | null
  place_id:    string   // pinned devices only — the fetch excludes unplaced ones
}

export interface OwnGround {
  places: OwnPlace[]
  // Devices WITH a place_id (S4 2/2) — each pins at its place's anchor point.
  // Unplaced devices are honestly off the map (the Devices tab is the full
  // registry); the server fetch never sends them.
  devices: OwnDevice[]
  // True when the server-side read failed — the status line says so
  // (never a silent absence for a signed-in user).
  error:  boolean
}

type Status = 'loading' | 'ok' | 'empty' | 'error'

// Shared legend / freshness card for a vector layer.
function LegendCard({ layer, status, asOf, count }: { layer: VectorLayer; status: Status; asOf: string | null; count: number }) {
  // Status line, in priority order. 'empty' (honest-good, e.g. "No active alerts") is
  // distinct from 'error' (honest-degraded, "temporarily unavailable"). An 'ok' layer
  // with no asOf (e.g. alerts) shows a live count instead of a date.
  const line =
    status === 'loading'
      ? (layer.loadingNote ?? 'Loading…')
      : status === 'error'
        ? <span style={{ color: warning }}>{layer.failure.note}</span>
        : status === 'empty'
          ? <span className="text-secondary-ink">{layer.emptyNote ?? 'None active'}</span>
          : asOf
            ? `${layer.asOfLabel ?? 'As of'} ${asOf}`
            : <span className="text-secondary-ink">{count} active</span>
  return (
    <div className="absolute bottom-3 right-3 rounded-lg border border-black/10 bg-white/95 px-3 py-2 font-dm-sans" style={{ zIndex: MAP_LAYER.control }}>
      <div className="text-[14px] font-semibold text-forest-green">{layer.attribution}</div>
      <div className="mb-1.5 text-[14px] text-secondary-ink">{line}</div>
      {layer.legend.map(({ color, label }) => (
        <div key={label} className="mb-0.5 flex items-center gap-1.5 text-[14px] text-secondary-ink">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color, border: '1px solid rgba(0,0,0,0.15)' }} />
          {label}
        </div>
      ))}
    </div>
  )
}

// ─── County-boundary base grid (always-on, UNDER every layer) ──────────────────
// Static cattle-belt county outlines (1,169 counties, GEOID-only, ~42 KB gzipped),
// fetched ONCE and drawn as a thin stroke-only reference grid on a CANVAS renderer
// (~1,169 paths drawn to one canvas, NOT 1,169 SVG nodes — smooth on the cab). The
// grid is interactive:false → it captures no taps, so alert popups still fire and the
// grid never eats a tap; the data layers keep their own (default SVG) renderer, so
// USDM/alerts draw exactly as before. Inserted as the FIRST child of each MapContainer
// → its renderer container is created first, so the grid sits at the BOTTOM of the
// overlay stack (under drought fills / alert polygons) and above the base + radar tiles
// (which live in the lower tilePane). Honest-degraded: if the asset fails to load, the
// map renders normally WITHOUT the grid — it's a reference overlay, not data, so there
// is no error state, just no lines.
const COUNTY_LINES_SRC = '/geo/cattle-belt-counties.json'

// Module-level cache so toggling tabs / re-mounting either map never re-fetches the
// (static, county-independent) grid.
let countyGeoCache: FeatureCollection | null = null

function CountyLines({ selectedFips }: { selectedFips?: string }) {
  const [geo, setGeo] = useState<FeatureCollection | null>(countyGeoCache)
  // Per-instance canvas renderer (a renderer binds to one map; only one map is mounted
  // at a time, but each CountyLines gets its own to be safe).
  const renderer = useMemo(() => L.canvas(), [])

  useEffect(() => {
    if (countyGeoCache) return            // already loaded this session — no re-fetch
    let cancelled = false
    fetch(COUNTY_LINES_SRC)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((g: FeatureCollection) => {
        if (cancelled) return
        countyGeoCache = g
        setGeo(g)
      })
      .catch(() => { /* reference overlay — on failure just render no grid, no error UI */ })
    return () => { cancelled = true }
  }, [])

  if (!geo) return null
  // Per-feature style: the SELECTED county (GEOID === selectedFips, both 5-char zero-padded
  // strings — no normalization) draws a heavier near-black outline so the rancher finds it
  // at a glance; every other county keeps the thin gray grid. Still stroke-only and
  // interactive:false (no fill to fight the data, never eats an alert tap). The closure is
  // a fresh reference each render, so on a county change react-leaflet's GeoJSON re-applies
  // it via setStyle — no key bump, no re-fetch (the cached `data` ref is unchanged).
  return (
    <GeoJSON
      data={geo}
      interactive={false}
      style={(feature) =>
        feature?.properties?.GEOID === selectedFips
          ? { color: '#1f2937', weight: 1.75, opacity: 0.9, fill: false, interactive: false, renderer }
          : { color: '#9ca3af', weight: 0.5,  opacity: 0.5, fill: false, interactive: false, renderer }
      }
    />
  )
}

// ─── Shared vector-layer fetch (hook) ──────────────────────────────────────────
// The fetch half of a vector layer: proxy → GeoJSON + asOf, the three-state honesty
// contract, and the per-endpoint session cache. NON-BLOCKING (runs in an effect AFTER
// paint, so it never delays the map render) and REQUEST-TIMED-OUT via timeoutSignal()
// (the standing external-fetch rule) — a hung/slow upstream becomes an honest 'error'
// instead of a permanent 'loading', never a false-empty. Used by BOTH the Drought
// Monitor view and the radar alerts overlay, so they share ONE fetch path, not two.
// Null endpoint/layer is tolerated (defensive: if alerts were ever unregistered) — it
// simply fetches nothing.
function useVectorLayer(endpoint: string | null, layer: VectorLayer | null) {
  const cached = endpoint ? layerCache.get(endpoint) : undefined
  const [geo, setGeo]       = useState<FeatureCollection | null>(cached?.geo ?? null)
  const [status, setStatus] = useState<Status>(cached ? 'ok' : 'loading')
  const [asOfMs, setAsOfMs] = useState<number | null>(cached?.asOfMs ?? null)

  // Reset to the new endpoint's cached state (or loading) the instant endpoint changes,
  // so a county switch on a NON-remounting host (the radar view) never shows the previous
  // county's polygons while the new fetch runs. React's sanctioned "adjust state when a
  // prop changes" pattern: compare a tracked STATE value during render (no extra paint).
  // Drought Monitor is keyed/remounted by its parent, so prevEndpoint already matches
  // there → this never fires, leaving that path byte-for-byte unchanged.
  const [prevEndpoint, setPrevEndpoint] = useState(endpoint)
  if (prevEndpoint !== endpoint) {
    setPrevEndpoint(endpoint)
    const c = endpoint ? layerCache.get(endpoint) : undefined
    setGeo(c?.geo ?? null)
    setAsOfMs(c?.asOfMs ?? null)
    setStatus(c ? 'ok' : 'loading')
  }

  useEffect(() => {
    if (!endpoint || !layer) return
    if (layerCache.has(endpoint)) return  // already loaded this session — no re-fetch / no flash
    let cancelled = false
    fetch(endpoint, { signal: timeoutSignal() })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((g: FeatureCollection & { releaseDate?: number; error?: boolean }) => {
        if (cancelled) return
        // Three-state honesty: error:true is a real failure; features:[] WITHOUT error
        // is genuinely empty — honest-good for flagged layers (alerts → "No active
        // alerts"), but treated as error for others (USDM) exactly as before.
        // Clear any prior geometry on a non-ok result so the map never keeps drawing
        // a previous layer/county's polygons under a new status (the cross-layer bleed).
        if (g.error) { setGeo(null); setAsOfMs(null); setStatus('error'); return }
        if (!Array.isArray(g.features) || g.features.length === 0) {
          setGeo(null); setAsOfMs(null); setStatus(layer.emptyIsHonest ? 'empty' : 'error'); return
        }
        const ms = layer.asOfFrom ? layer.asOfFrom(g) : null
        layerCache.set(endpoint, { geo: g, asOfMs: ms })
        setGeo(g); setAsOfMs(ms); setStatus('ok')
      })
      .catch(() => { if (!cancelled) setStatus('error') })  // includes AbortError (timeout) → honest error
    return () => { cancelled = true }
  }, [endpoint, layer])

  return { geo, status, asOfMs }
}

// ─── Shared vector GeoJSON overlay ─────────────────────────────────────────────
// The drawable half: one <GeoJSON> with the layer's style (or a per-host override, e.g.
// the radar alerts' heavier fill) and the alerts-scoped popup. Droppable as a child of
// ANY MapContainer — the Drought Monitor map and the radar map both render it, so the
// GeoJSON + popup code lives in exactly one place.
function VectorOverlay({ layer, geo, styleOverride }: {
  layer:          VectorLayer
  geo:            FeatureCollection
  styleOverride?: VectorLayer['style']
}) {
  return (
    <GeoJSON
      data={geo}
      style={styleOverride ?? layer.style}
      onEachFeature={(feature, lyr) => {
        // Tap-to-identify, ALERTS-SCOPED: bind a popup only for layers that define
        // clickInfo (alerts). USDM has no clickInfo → this no-ops, no behaviour change.
        if (!layer.clickInfo) return
        const { title, body } = layer.clickInfo(feature)
        lyr.bindPopup(
          `<strong>${escapeHtml(title)}</strong>${body ? `<br><span>${escapeHtml(body)}</span>` : ''}`,
        )
      }}
    />
  )
}

// ─── Own-ground overlay (S4) — the user's places, drawn ABOVE the data layer ───
// Rendered as an ADDITIONAL child of the active view's MapContainer, so the USDM
// layer beneath is untouched (coexistence, not replacement). Defensive by
// design: a malformed geometry never crashes the map — that place is skipped
// AND counted, and the status line under the map says so.

const PLACE_GEOMETRY_TYPES = new Set(['Point', 'Polygon', 'MultiPolygon'])

// Splits places into drawable (valid GeoJSON of a supported type) vs skipped.
// Shared by the overlay (what to draw) and the status line (what to admit).
export function splitDrawablePlaces(places: OwnPlace[]): { drawable: OwnPlace[]; skipped: number } {
  const drawable = places.filter(p => {
    const g = p.geometry as { type?: unknown; coordinates?: unknown } | null
    return !!g && typeof g === 'object' && typeof g.type === 'string' &&
      PLACE_GEOMETRY_TYPES.has(g.type) && Array.isArray(g.coordinates)
  })
  return { drawable, skipped: places.length - drawable.length }
}

// Anchor point for a device pin: a Point place pins exactly there; a Polygon /
// MultiPolygon pins at its bounding-box center (client-side, no PostGIS).
export function placeAnchor(geometry: unknown): [number, number] | null {
  const g = geometry as { type?: string; coordinates?: unknown } | null
  if (!g || typeof g !== 'object' || !Array.isArray(g.coordinates)) return null
  if (g.type === 'Point') {
    const [lon, lat] = g.coordinates as number[]
    return typeof lat === 'number' && typeof lon === 'number' ? [lat, lon] : null
  }
  if (g.type === 'Polygon' || g.type === 'MultiPolygon') {
    const pts = (g.type === 'Polygon'
      ? (g.coordinates as number[][][]).flat()
      : (g.coordinates as number[][][][]).flat(2)
    ).filter(p => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number')
    if (!pts.length) return null
    const lons = pts.map(p => p[0])
    const lats = pts.map(p => p[1])
    return [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lons) + Math.max(...lons)) / 2]
  }
  return null
}

// Coarse relative time for the pin popup — 'Never' is the honest word for null.
function agoLabel(iso: string | null): string {
  if (!iso) return 'Never'
  const ms = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(ms) || ms < 60_000) return 'Just now'
  const min = Math.floor(ms / 60_000)
  if (min < 60) return `${min} min ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} hr ago`
  const d = Math.floor(hr / 24)
  return d === 1 ? 'Yesterday' : `${d} days ago`
}

// Device pins — rust dots (brand accent: hardware, not ground) above the place
// shapes; popup = the registry glance (name · battery · last-seen). A device on
// a place whose geometry can't anchor simply doesn't pin (its place is already
// counted in the status line's partial state).
function DevicePins({ devices, places }: { devices: OwnDevice[]; places: OwnPlace[] }) {
  const anchorByPlace = new Map(places.map(p => [p.id, placeAnchor(p.geometry)]))
  return (
    <>
      {devices.map(d => {
        const anchor = anchorByPlace.get(d.place_id)
        if (!anchor) return null
        const battery = d.battery_pct != null ? `${d.battery_pct}%` : '—'
        return (
          <CircleMarker
            key={d.id}
            center={anchor}
            radius={4}
            pathOptions={{ color: cream, weight: 1.5, fillColor: rust, fillOpacity: 1 }}
          >
            <Popup>
              <strong>{d.name}</strong> · {battery} · {agoLabel(d.last_seen)}
            </Popup>
          </CircleMarker>
        )
      })}
    </>
  )
}

function PlacesOverlay({ places }: { places: OwnPlace[] }) {
  // One FeatureCollection over the drawable places; keyed by the id list so a
  // changed set remounts and Leaflet redraws (the VectorOverlay convention).
  const geo = useMemo<FeatureCollection>(() => ({
    type: 'FeatureCollection',
    features: places.map(p => ({
      type: 'Feature' as const,
      properties: { name: p.name, kind: p.kind },
      geometry: p.geometry as FeatureCollection['features'][number]['geometry'],
    })),
  }), [places])

  return (
    <GeoJSON
      key={places.map(p => p.id).join(',')}
      data={geo}
      // Field polygons: forest-green outline + light fill — deliberately distinct
      // from every USDM hex so ground never reads as drought class.
      style={{ color: forestGreen, weight: 2, fillColor: forestGreen, fillOpacity: 0.12 }}
      // Tank/stackyard points: small solid forest-green dot with a cream ring.
      pointToLayer={(_f, latlng) =>
        L.circleMarker(latlng, { radius: 6, color: cream, weight: 2, fillColor: forestGreen, fillOpacity: 1 })}
      onEachFeature={(f, layer) => {
        const p = (f.properties ?? {}) as { name?: string; kind?: string }
        const name = escapeHtml(p.name ?? 'Place')
        const kind = p.kind ? ` · ${escapeHtml(p.kind)}` : ''
        layer.bindPopup(`<strong>${name}</strong>${kind}`)
      }}
    />
  )
}

// Generic VECTOR layer view — its OWN MapContainer (Drought Monitor). Fetches via the
// shared hook, draws via the shared overlay; behaviour is identical to before the
// extraction (same condition, same key on the GeoJSON via the keyed overlay, same style).
function VectorLayerView({ layer, runtime, center, zoom, countyLabel, selectedFips, children }: {
  layer:        VectorLayer
  runtime?:     LayerRuntime
  center:       [number, number]
  zoom:         number
  countyLabel:  string
  selectedFips?: string
  // Extra map children drawn above the data layer (S4: the own-ground overlay).
  children?:    React.ReactNode
}) {
  // County-dynamic endpoint (e.g. alerts ?area=ST) is injected via runtime; layers
  // without one (USDM) fall back to their static registry endpoint, unchanged.
  const endpoint = runtime?.endpoint ?? layer.endpoint
  const { geo, status, asOfMs } = useVectorLayer(endpoint, layer)

  const asOf          = asOfMs ? fmtEpoch(asOfMs) : null
  const fallbackImage = runtime?.fallbackImage

  // Honest failure: if the proxy errored and a static fallback image exists, show it.
  if (status === 'error' && fallbackImage?.url) {
    return (
      <div className="overflow-hidden rounded-xl border border-forest-green/10 bg-white">
        <div className="border-b border-forest-green/10 px-4 py-3">
          <h3 className="font-fraunces text-base font-semibold text-forest-green">{layer.attribution}</h3>
          <p className="mt-0.5 font-dm-sans text-[14px]" style={{ color: warning }}>
            Interactive map temporarily unavailable — showing the latest static map.
          </p>
        </div>
        <div className="p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fallbackImage.url} alt={`${layer.attribution} — ${countyLabel}`} className="w-full rounded-lg object-contain" loading="lazy" />
          <p className="mt-3 font-dm-sans text-[14px] text-secondary-ink">
            Source:{' '}
            <a href={fallbackImage.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center underline hover:text-secondary-ink">
              {layer.attribution}
            </a>
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className={`${MAP_SEAL} h-[400px] overflow-hidden rounded-xl border border-forest-green/10`} data-audit="map-box">
      <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        {/* County base grid FIRST → bottom of the overlay stack, under the data layer. */}
        <CountyLines selectedFips={selectedFips} />
        <ImageryLayer basemap="street" />
        {status === 'ok' && geo && (
          // Keyed by asOfMs (USDM: release date) ?? layer.id — remounts the GeoJSON on new
          // data so Leaflet redraws, exactly as the inline GeoJSON key did before extraction.
          <VectorOverlay key={asOfMs ?? layer.id} layer={layer} geo={geo} />
        )}
        {children}
      </MapContainer>
      <LegendCard layer={layer} status={status} asOf={asOf} count={geo?.features.length ?? 0} />
    </div>
  )
}

// ─── Animated RADAR layer renderer (National Weather Service) ──────────────────
// Structurally separate from VectorLayerView: frames of NOAA's radar image service
// cycling over the base map (no GeoJSON). Opens on the LATEST frame only (ONE
// tile-set, light for 3G); a play control loops the recent frames on demand. While
// playing it renders TWO buffers and CROSS-FADES opacity between the outgoing and
// incoming frame (masking the positional jump a hard swap shows as a pop), and
// PRELOADS the loop's tiles so frames don't arrive in chunks — both opt-in on PLAY, so
// the cab open cost is unchanged. All knobs (frameCount, loopSpeedMs cadence, fadeMs,
// tile size) come from the RadarLayer def (the swap point). Honest: every frame is
// drawn by its own id and its own time is printed; an open map asks for the list again
// every few minutes; a newest frame past oldAfterMin says how old it is; a failed
// read shows "temporarily unavailable" with the base map still live — never a stale
// frame presented as current.
interface RadarFrame { id: number; time: number }

// One frame, as export tiles straight from NOAA. A new frame is a new Leaflet layer
// (its URL is not a template Leaflet can re-fill), and its opacity is set after it is
// made so a cross-fade only ever changes opacity.
function RadarFrameTiles({ service, frameId, size, opacity, fade }: { service: string; frameId: number; size: number; opacity: number; fade: boolean }) {
  const map = useMap()
  const layerRef = useRef<L.TileLayer | null>(null)
  useEffect(() => {
    const down = Math.log2(size / 256)   // a 512-px tile at map zoom Z is the XYZ tile one zoom out
    const Frame = L.TileLayer.extend({
      getTileUrl(coords: L.Coords) { return radarTileUrl(service, frameId, size, coords.z - down, coords.x, coords.y) },
    })
    const Ctor = Frame as unknown as new (url: string, opts?: L.TileLayerOptions) => L.TileLayer
    const layer = new Ctor('', { opacity: 0, zIndex: MAP_LAYER.radarTiles, tileSize: size, className: fade ? 'leaflet-radar-fade' : undefined })
    layer.addTo(map)
    layerRef.current = layer
    return () => { map.removeLayer(layer); layerRef.current = null }
  }, [map, service, frameId, size, fade])
  useEffect(() => { layerRef.current?.setOpacity(opacity) }, [opacity, map, service, frameId, size, fade])
  return null
}

function RadarLayerView({ layer, center, zoom, selectedFips, alertsEndpoint }: { layer: RadarLayer; center: [number, number]; zoom: number; selectedFips?: string; alertsEndpoint: string | null }) {
  const [service, setService] = useState<string | null>(null)
  const [frames, setFrames]   = useState<RadarFrame[]>([])
  const [status, setStatus]   = useState<'loading' | 'ok' | 'error'>('loading')
  const [ageMin, setAgeMin]   = useState<number | null>(null)   // the newest frame's age when the list was last read
  const [idx, setIdx]         = useState(0)           // active (front) frame
  const [prevIdx, setPrevIdx] = useState(0)           // outgoing (fading-out) frame
  const [front, setFront]     = useState<'a' | 'b'>('a')   // which of the two buffers is on top
  const [playing, setPlaying] = useState(layer.defaultMode === 'loop')
  const mapRef = useRef<L.Map | null>(null)

  // ALERTS OVERLAY — same shared fetch path as the Drought Monitor view (NON-blocking +
  // timed-out), so a slow/hung api.weather.gov never delays the radar paint; the overlay
  // just arrives when ready (or shows an honest status). Polygons reuse commit-2's
  // per-event NWS colors with a HEAVIER fill (0.18 vs 0.08) so the radar reads through;
  // NON_RENDERING events stay non-drawing (fill:false wins over the override). Honest
  // status surfaced below — fetch-fail must never look like a quiet day.
  const { geo: alertsGeo, status: alertsStatus } = useVectorLayer(alertsEndpoint, ALERTS_LAYER)
  const radarAlertStyle: VectorLayer['style'] = (feature) =>
    ALERTS_LAYER ? { ...ALERTS_LAYER.style(feature), fillOpacity: 0.18 } : {}
  const alertsCount = alertsGeo?.features.length ?? 0

  // Read the frame list, and again every refreshMs while the map is open, so a map
  // left up never keeps calling an old frame the latest. Each read lands on the LATEST
  // frame (no auto-loop unless defaultMode says). A read that fails takes the radar
  // down to "temporarily unavailable" until one succeeds.
  useEffect(() => {
    let cancelled = false
    const read = () => {
      fetch(layer.endpoint, { signal: timeoutSignal() })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
        .then((d: { service?: string | null; frames?: RadarFrame[]; error?: boolean }) => {
          if (cancelled) return
          if (d.error || !d.service || !Array.isArray(d.frames) || d.frames.length === 0) { setStatus('error'); return }
          const recent = d.frames.slice(-layer.frameCount)           // most-recent N
          const last = recent.length - 1
          setService(d.service); setFrames(recent); setIdx(last); setPrevIdx(last); setStatus('ok')   // latest
          setAgeMin(Math.max(0, Math.round((Date.now() / 1000 - recent[last].time) / 60)))
        })
        .catch(() => { if (!cancelled) setStatus('error') })
    }
    read()
    const t = setInterval(read, layer.refreshMs)
    return () => { cancelled = true; clearInterval(t) }
  }, [layer.endpoint, layer.frameCount, layer.refreshMs])

  // Loop only while playing — advance the frame AND flip the front buffer, so the new
  // frame fades IN (0 → opacity) while the outgoing one fades OUT. The two-buffer swap is
  // what turns the old hard cut into a cross-fade.
  useEffect(() => {
    if (!playing || frames.length < 2) return
    const t = setInterval(() => {
      setIdx(i => { setPrevIdx(i); return (i + 1) % frames.length })
      setFront(f => (f === 'a' ? 'b' : 'a'))
    }, layer.loopSpeedMs)
    return () => clearInterval(t)
  }, [playing, frames.length, layer.loopSpeedMs])

  // PRELOAD — opt-in on PLAY only (cab open cost unchanged). Warm the browser cache for
  // the visible viewport across every loop frame, so frames don't arrive in chunks mid-
  // loop (the load-flash). Best-effort and capped — these are pictures NOAA draws on
  // request, so a zoomed-out view must not fire a storm of them; the URLs are the very
  // ones the buffers then ask for, so those come straight from cache.
  useEffect(() => {
    if (!playing || !service || frames.length < 2) return
    const map = mapRef.current
    if (!map) return
    const mapZoom = Math.round(map.getZoom())
    const z = mapZoom - Math.log2(layer.tileSize / 256)
    const b = map.getBounds()
    const nw = map.project(b.getNorthWest(), mapZoom).divideBy(layer.tileSize).floor()
    const se = map.project(b.getSouthEast(), mapZoom).divideBy(layer.tileSize).floor()
    const cols = Math.max(0, Math.min(se.x - nw.x + 1, 4))
    const rows = Math.max(0, Math.min(se.y - nw.y + 1, 4))
    const imgs: HTMLImageElement[] = []
    for (const f of frames) {
      for (let dx = 0; dx < cols; dx++) {
        for (let dy = 0; dy < rows; dy++) {
          const img = new Image()
          img.src = radarTileUrl(service, f.id, layer.tileSize, z, nw.x + dx, nw.y + dy)
          imgs.push(img)
        }
      }
    }
    return () => { imgs.forEach(i => { i.src = '' }) }
  }, [playing, service, frames, layer.tileSize])

  const frame  = frames[idx]
  const aFrame = frames[front === 'a' ? idx : prevIdx]   // buffer A
  const bFrame = frames[front === 'b' ? idx : prevIdx]   // buffer B
  const asOf = frame ? new Date(frame.time * 1000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : null
  const old = ageMin != null && ageMin > layer.oldAfterMin

  return (
    <div className={`${MAP_SEAL} h-[400px] overflow-hidden rounded-xl border border-forest-green/10`} data-audit="map-box">
      {/* Cross-fade timing — the className lands on each radar buffer's Leaflet layer
          container, whose opacity setOpacity animates over fadeMs (a radar-def knob). */}
      <style dangerouslySetInnerHTML={{ __html: `.leaflet-radar-fade{transition:opacity ${layer.fadeMs}ms linear;}` }} />
      <MapContainer ref={mapRef} center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        {/* County base grid on the RADAR default view too — sits under the radar tiles. */}
        <CountyLines selectedFips={selectedFips} />
        <ImageryLayer basemap="street" />
        {/* Paused / latest: ONE tile-set (light for the cab). Playing: TWO buffers that
            cross-fade — the new frame fades in as the old fades out. */}
        {status === 'ok' && !playing && service && frame && (
          <RadarFrameTiles service={service} frameId={frame.id} size={layer.tileSize} opacity={layer.opacity} fade={false} />
        )}
        {status === 'ok' && playing && service && aFrame && (
          <RadarFrameTiles service={service} frameId={aFrame.id} size={layer.tileSize} opacity={front === 'a' ? layer.opacity : 0} fade />
        )}
        {status === 'ok' && playing && service && bFrame && (
          <RadarFrameTiles service={service} frameId={bFrame.id} size={layer.tileSize} opacity={front === 'b' ? layer.opacity : 0} fade />
        )}
        {/* Alerts LAST → top of the stack (base → radar → county lines → alerts). Draws
            ONLY on 'ok'; keyed by endpoint so a county switch remounts it fresh (no bleed). */}
        {ALERTS_LAYER && alertsStatus === 'ok' && alertsGeo && (
          <VectorOverlay key={alertsEndpoint ?? 'alerts'} layer={ALERTS_LAYER} geo={alertsGeo} styleOverride={radarAlertStyle} />
        )}
      </MapContainer>

      {/* Play/pause (only when there's a loop to run). */}
      {status === 'ok' && frames.length > 1 && (
        <button
          type="button"
          onClick={() => setPlaying(p => !p)}
          aria-pressed={playing}
          className="absolute bottom-3 left-3 rounded-lg border border-black/10 bg-white/95 px-3 py-1.5 font-dm-sans text-[14px] font-semibold text-forest-green hover:bg-white" style={{ zIndex: MAP_LAYER.control }}
        >
          {playing ? '❚❚ Pause' : '▶ Play'}
        </button>
      )}

      {/* Alerts honest-status chip (TOP-RIGHT so it never covers Leaflet's zoom +/- at
          top-left) — the merge's honest-degraded guarantee: a fetch-fail must NOT look like
          a quiet day. SEPARATE from the radar legend (below) and NOT a per-event color
          legend (that's a held-back later slice). 'ok' draws polygons + shows the count;
          'empty' = a genuine quiet day; 'error' (incl. the request timeout) = rust "Alerts
          unavailable"; 'loading' stays silent so the radar never looks blocked. */}
      {ALERTS_LAYER && alertsStatus !== 'loading' && (
        <div className="absolute top-3 right-3 rounded-lg border border-black/10 bg-white/95 px-3 py-1.5 font-dm-sans text-[14px]" style={{ zIndex: MAP_LAYER.control }}>
          {alertsStatus === 'error'
            ? <span style={{ color: warning }}>Alerts unavailable</span>
            : alertsStatus === 'empty'
              ? <span className="text-secondary-ink">No active alerts</span>
              : <span className="text-ink">{alertsCount} active alert{alertsCount !== 1 ? 's' : ''}</span>}
        </div>
      )}

      {/* Legend + the frame's own time ("Radar as of HH:MM"), how old the newest one is
          once that matters, or the honest-degraded note. */}
      <div className="absolute bottom-3 right-3 max-w-[176px] rounded-lg border border-black/10 bg-white/95 px-3 py-2 font-dm-sans" style={{ zIndex: MAP_LAYER.control }}>
        <div className="text-[14px] font-semibold leading-tight text-forest-green">{layer.attribution}</div>
        <div className="mb-1.5 text-[14px] text-secondary-ink">
          {status === 'loading'
            ? (layer.loadingNote ?? 'Loading…')
            : status === 'error'
              ? <span style={{ color: warning }}>{layer.failure.note}</span>
              : asOf
                ? <>Radar as of {asOf}{old && <span style={{ color: warning }} data-audit="radar-old"> · newest is {ageMin} min old</span>}</>
                : ''}
        </div>
        {layer.legend.map(({ color, label }) => (
          <div key={label} className="mb-0.5 flex items-center gap-1.5 text-[14px] text-secondary-ink">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: color, border: '1px solid rgba(0,0,0,0.15)' }} />
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── ArcGIS export tiles (shared by every raster layer) ────────────────────────
// Dynamic ArcGIS MapServers are export-only (no XYZ cache), so we subclass L.TileLayer
// and build a per-tile `export` URL from each tile's Web-Mercator (3857) bbox. We pass
// imageSR=3857, so even a service whose NATIVE SR isn't web-mercator (e.g. WPC QPF's
// sphere CRS) is reprojected server-side and returns a 3857-aligned PNG — no client
// reprojection. Used by AHPS observed precip AND WPC QPF forecast. Tiles load as <img>
// straight from NOAA (the same direct path as the radar). zIndex sits above the base
// map; the county grid lives in the overlayPane (always above the tilePane) so the
// outline draws over it.
function ArcgisExportTiles({ service, layerId, opacity }: { service: string; layerId: number; opacity: number }) {
  const map = useMap()
  useEffect(() => {
    const R = 20037508.342789244   // Web-Mercator world half-extent (meters)
    const AhpsLayer = L.TileLayer.extend({
      getTileUrl(coords: L.Coords) {
        const span = (2 * R) / 2 ** coords.z
        const xmin = -R + coords.x * span
        const xmax = -R + (coords.x + 1) * span
        const ymax =  R - coords.y * span
        const ymin =  R - (coords.y + 1) * span
        return `${service}/export?bbox=${xmin},${ymin},${xmax},${ymax}` +
          `&bboxSR=3857&imageSR=3857&size=256,256&dpi=96&format=png32&transparent=true` +
          `&layers=show:${layerId}&f=image`
      },
    })
    // url template unused (getTileUrl is overridden). Leaflet's Class.extend returns a
    // no-arg-typed constructor, so cast it to the real TileLayer (url, options) signature.
    const Ctor = AhpsLayer as unknown as new (url: string, opts?: L.TileLayerOptions) => L.TileLayer
    const layer = new Ctor('', { opacity, zIndex: MAP_LAYER.rainTiles })
    layer.addTo(map)
    return () => { map.removeLayer(layer) }
  }, [map, service, layerId, opacity])
  return null
}

// Generic RASTER layer view — its OWN MapContainer (AHPS observed precip). Sibling of
// RadarLayerView: base map + county grid + the export-tile raster + an in-view 30/90-day
// control + a legend/freshness card. Honest-degraded: the raster draws only when the
// availability probe is healthy; on loading/error the base map + county grid still paint,
// with the honest note in the legend card — never a blank layer pretending to be loaded.
function RasterLayerView({ layer, center, zoom, selectedFips }: {
  layer:         RasterLayer
  center:        [number, number]
  zoom:          number
  selectedFips?: string
}) {
  const [winIdx, setWinIdx] = useState(layer.defaultWindow ?? 0)
  const win = layer.windows[winIdx] ?? layer.windows[0]

  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading')
  // Proxy metadata. AHPS/QPF return a flat `asOf` shared by all windows; the CPC outlooks
  // return per-horizon `{ issued, valid }` keyed by window.key (different issued dates +
  // valid labels per horizon). We store the whole response and resolve per active window.
  const [meta, setMeta] = useState<{
    asOf?: string | null
    horizons?: Record<string, { issued?: string | null; valid?: string }>
  } | null>(null)

  // Availability + freshness via the thin proxy (timed-out, like the vector hook). A
  // slow/hung NOAA never blocks the paint; the layer resolves to ok / error when it answers.
  useEffect(() => {
    let cancelled = false
    fetch(layer.endpoint, { signal: timeoutSignal() })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error('bad status'))))
      .then((d: {
        ok?: boolean
        error?: boolean
        asOf?: string | null
        horizons?: Record<string, { issued?: string | null; valid?: string }>
      }) => {
        if (cancelled) return
        if (d.error || !d.ok) { setStatus('error'); return }
        setMeta({ asOf: d.asOf ?? null, horizons: d.horizons }); setStatus('ok')
      })
      .catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
  }, [layer.endpoint])

  // Per active window: a per-horizon entry (outlooks) wins; else the flat asOf (AHPS/QPF).
  // `lead` is the label shown before the date (the outlook's composed "valid", else the
  // window label); `dateRaw` is the issued/as-of date for that window.
  const horizon = win.key && meta?.horizons ? meta.horizons[win.key] : undefined
  const lead = horizon?.valid ?? win.label
  const dateRaw = horizon?.issued ?? meta?.asOf ?? null
  const asOfText = dateRaw
    ? new Date(`${dateRaw}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : null

  return (
    <div className={`${MAP_SEAL} h-[400px] overflow-hidden rounded-xl border border-forest-green/10`} data-audit="map-box">
      <MapContainer center={center} zoom={layer.defaultZoom ?? zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        {/* County base grid FIRST → overlayPane sits above the tilePane, so the county
            outline draws OVER the precip raster (county outlined, precip colored inside). */}
        <CountyLines selectedFips={selectedFips} />
        <ImageryLayer basemap="street" />
        {/* Export tiles only when the probe is healthy; keyed by window so a 30↔90 switch
            swaps the raster cleanly. */}
        {status === 'ok' && (
          <ArcgisExportTiles
            key={`${win.service ?? layer.service}|${win.layerId}`}
            service={win.service ?? layer.service}
            layerId={win.layerId}
            opacity={layer.opacity}
          />
        )}
      </MapContainer>

      {/* In-view window control — BOTTOM-RIGHT so the interactive toggle sits in the phone
          thumb-zone (the read-only legend takes the top). Right-aligned, so it stays clear
          of Leaflet's zoom +/- (top-left). */}
      <div className="absolute bottom-3 right-3 flex gap-1 rounded-lg border border-black/10 bg-white/95 p-1" style={{ zIndex: MAP_LAYER.control }}>
        {layer.windows.map((w, i) => (
          <button
            key={w.label}
            type="button"
            onClick={() => setWinIdx(i)}
            aria-pressed={i === winIdx}
            className={`rounded-md px-2.5 py-1 font-dm-sans text-[14px] font-semibold transition-colors ${
              i === winIdx ? 'bg-forest-green text-cream' : 'text-secondary-ink hover:text-forest-green'
            }`}
          >
            {w.label}
          </button>
        ))}
      </div>

      {/* Legend + freshness / honest-degraded note — the ACTIVE window's scale (the service
          maps the same palette to different inch breaks per window). Read-only, so it takes
          the TOP-RIGHT (the interactive window toggle moved to the bottom thumb-zone); still
          right-aligned, clear of Leaflet's zoom +/- (top-left). Compact corner key with a
          SHORT title (the full "NOAA/NWS AHPS" attribution already shows in the caption under
          the map) and a width cap so a long "as of"/error note wraps instead of covering the
          county. */}
      <div className="absolute top-3 right-3 max-w-[128px] rounded-lg border border-black/10 bg-white/95 px-2 py-1.5 font-dm-sans" style={{ zIndex: MAP_LAYER.control }}>
        <div className="text-[14px] font-semibold leading-tight text-forest-green">{layer.legendTitle}</div>
        <div className="mb-1 text-[14px] leading-tight text-secondary-ink">
          {status === 'loading'
            ? 'Loading…'
            : status === 'error'
              ? <span style={{ color: warning }}>{layer.failure.note}</span>
              : asOfText
                ? `${lead} · ${layer.asOfPrefix} ${asOfText}`
                : lead}
        </div>
        {win.legend.map(({ color, label }) => (
          <div key={label} className="mb-0.5 flex items-center gap-1 text-[14px] leading-tight text-secondary-ink">
            <span className="inline-block h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: color, border: '1px solid rgba(0,0,0,0.15)' }} />
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function RegionalMapClient({ center, countyLabel, fips, runtime = {}, ownGround }: RegionalMapClientProps) {
  // Toggle = registry layers flagged for the toggle only. After the North Star v3 §6
  // collapse that is USDM alone (radar + the precip/outlook rasters are parked with
  // inToggle:false, same mechanism alerts always used) — so the map opens on the
  // FIRST VISIBLE layer, not LAYERS[0], and the grid below only renders with 2+ tabs.
  const tabs = LAYERS.filter(l => l.inToggle !== false).map(l => ({ id: l.id, label: l.label }))
  const [tab, setTab] = useState<string>(tabs[0]?.id ?? 'usdm')
  const mapCenter = center ?? CONUS
  const mapZoom   = center ? 6 : 4

  const activeLayer = LAYERS.find(l => l.id === tab)

  // alerts' county-dynamic endpoint (runtime ?area=ST) → fed to the radar overlay.
  const alertsEndpoint = ALERTS_LAYER ? (runtime.alerts?.endpoint ?? ALERTS_LAYER.endpoint) : null

  // Own ground (S4): drawable vs skipped, shared by the overlay and the status line.
  const { drawable: drawablePlaces, skipped: placesSkipped } = splitDrawablePlaces(ownGround?.places ?? [])

  return (
    <div>
      {activeLayer?.type === 'vector' ? (
        // Key by the resolved endpoint (county-dynamic for alerts) so the view REMOUNTS
        // fresh on a layer OR county change — geo/status re-init per layer from the
        // per-endpoint cache, so no prior layer's/county's geometry can bleed through.
        <VectorLayerView key={runtime[activeLayer.id]?.endpoint ?? activeLayer.id} layer={activeLayer} runtime={runtime[activeLayer.id]} center={mapCenter} zoom={mapZoom} countyLabel={countyLabel} selectedFips={fips}>
          {/* Own ground rides ABOVE the data layer; absent for signed-out (no prop).
              Only the visible (vector/USDM) view carries it in v0 — thread the same
              children into the radar/raster views if a layer ever un-parks. */}
          {drawablePlaces.length > 0 && <PlacesOverlay places={drawablePlaces} />}
          {drawablePlaces.length > 0 && (ownGround?.devices.length ?? 0) > 0 && (
            <DevicePins devices={ownGround!.devices} places={drawablePlaces} />
          )}
        </VectorLayerView>
      ) : activeLayer?.type === 'radar' ? (
        // Animated radar tiles + the alerts overlay (county-dynamic endpoint).
        <RadarLayerView key={activeLayer.id} layer={activeLayer} center={mapCenter} zoom={mapZoom} selectedFips={fips} alertsEndpoint={alertsEndpoint} />
      ) : activeLayer?.type === 'raster' ? (
        // AHPS observed-precip export-tile raster + in-view 30/90-day control.
        <RasterLayerView key={activeLayer.id} layer={activeLayer} center={mapCenter} zoom={mapZoom} selectedFips={fips} />
      ) : null}
      {/* Block 63: a build with no map key says so in one line, and draws on plain ground. */}
      <KeyMissingLine />

      {/* Layer toggle grid — only when there's an actual choice (2+ visible layers).
          With the §6 collapse leaving USDM alone, this renders nothing; un-parking
          layers in layers.ts brings it back with no changes here. */}
      {tabs.length > 1 && (
        <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-forest-green/5 p-1">
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={`rounded-md px-3 py-1.5 font-dm-sans text-[16px] font-medium transition-colors ${
                tab === id ? 'bg-forest-green text-cream' : 'text-secondary-ink hover:text-forest-green'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <p className="mt-2 font-dm-sans text-[14px] text-secondary-ink">
        {activeLayer
          ? `Interactive ${activeLayer.attribution}, centered on your county.`
          : ''}
      </p>

      {/* Own-ground status line — ONLY speaks when something needs saying (error /
          empty / partial). A healthy map stays quiet; signed-out (no ownGround)
          says nothing at all. */}
      {ownGround && ownGround.error && (
        <p className="mt-1 font-dm-sans text-[14px]" style={{ color: warning }}>
          Your places are temporarily unavailable.
        </p>
      )}
      {ownGround && !ownGround.error && ownGround.places.length === 0 && (
        <p className="mt-1 font-dm-sans text-[14px] text-secondary-ink">
          No places yet — your fields and tanks will draw here.
        </p>
      )}
      {ownGround && !ownGround.error && ownGround.places.length > 0 && placesSkipped > 0 && (
        <p className="mt-1 font-dm-sans text-[14px] text-secondary-ink">
          {drawablePlaces.length} of {ownGround.places.length} places shown — {placesSkipped} {placesSkipped === 1 ? 'has' : 'have'} no drawn boundary yet.
        </p>
      )}
    </div>
  )
}
