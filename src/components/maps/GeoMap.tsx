import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { MarkerClusterGroup } from 'leaflet.markercluster'
import 'leaflet.markercluster/dist/MarkerCluster.Default.css'

/**
 * `precision` is shown in every popup and drawn differently on the map:
 *   'village-centre' – approximate point for a whole village (never an exact farm)
 *   'gps'            – exact coordinates the farmer chose to share
 */
export interface Marker { id: string; lat: number; lng: number; kind: 'farmer' | 'provider' | 'urgent' | 'group'; precision: 'village-centre' | 'gps'; label: string; html: string }

/** India's bounding box – used only as the neutral starting view; no coordinates are invented for states or districts. */
const INDIA_BOUNDS: L.LatLngBoundsExpression = [[6.5, 68], [37.5, 97.5]]

const icon = (m: Marker) => {
  const text = m.kind === 'provider' ? '▣' : m.kind === 'urgent' ? '!' : m.label
  return L.divIcon({ className: '', html: `<div class="pin ${m.kind} ${m.precision === 'gps' ? 'gps' : 'approx'}" role="img" aria-label="${m.kind} marker, ${m.precision === 'gps' ? 'exact location' : 'village centre'}"><span>${text}</span></div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] })
}

/**
 * Leaflet + OpenStreetMap standard tiles (attribution shown, no key). Overlapping markers are clustered/spiderfied
 * instead of being nudged to random positions. Heavy tile traffic is not appropriate for the public OSM servers:
 * see docs/MAPS.md for switching to a hosted free-tier tile provider before real launch.
 */
export function GeoMap({ markers, onTileError }: { markers: Marker[]; onTileError?: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const cluster = useRef<L.FeatureGroup | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { scrollWheelZoom: false }).fitBounds(INDIA_BOUNDS)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
      .on('tileerror', () => { setFailed(true); onTileError?.() }).addTo(m)
    const group = new MarkerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 45, spiderfyOnMaxZoom: true }) as unknown as L.FeatureGroup // v2 typings target a newer Leaflet type set
    m.addLayer(group); cluster.current = group
    map.current = m
    return () => { m.remove(); map.current = null }
  }, [onTileError])

  useEffect(() => {
    const c = cluster.current, m = map.current
    if (!c || !m) return
    c.clearLayers()
    markers.forEach((mk) => c.addLayer(L.marker([mk.lat, mk.lng], { icon: icon(mk), title: mk.label, keyboard: true }).bindPopup(`${mk.html}<br/><em>${mk.precision === 'gps' ? 'Exact location shared by the farmer.' : 'Village centre – approximate, not an exact farm or machine location.'}</em>`)))
    if (markers.length) m.fitBounds(L.latLngBounds(markers.map((x) => [x.lat, x.lng] as [number, number])), { padding: [30, 30], maxZoom: 12 })
    else m.fitBounds(INDIA_BOUNDS)
  }, [markers])

  return (
    <div>
      <div ref={el} className="map-box" role="region" aria-label="Map" />
      {failed && <p className="alert warn">Map tiles could not be loaded (offline or blocked). Use the list beside the map – it has the same information.</p>}
    </div>
  )
}
