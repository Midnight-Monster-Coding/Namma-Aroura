import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { JUNNAR_CENTER } from '../../data/villageData'

export interface Marker { id: string; lat: number; lng: number; kind: 'farmer' | 'provider' | 'urgent' | 'group'; label: string; html: string }

const icon = (m: Marker) => {
  const text = m.kind === 'provider' ? '▣' : m.kind === 'urgent' ? '!' : m.label
  return L.divIcon({ className: '', html: `<div class="pin ${m.kind}" role="img" aria-label="${m.kind} marker"><span>${text}</span></div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] })
}

/** Leaflet + OpenStreetMap tiles (standard tile layer, attribution shown, no API key). */
export function JunnarMap({ markers, onTileError }: { markers: Marker[]; onTileError?: () => void }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!el.current || map.current) return
    const m = L.map(el.current, { center: JUNNAR_CENTER, zoom: 11, scrollWheelZoom: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
      .on('tileerror', () => { setFailed(true); onTileError?.() }).addTo(m)
    layer.current = L.layerGroup().addTo(m)
    map.current = m
    return () => { m.remove(); map.current = null }
  }, [onTileError])

  useEffect(() => {
    if (!layer.current) return
    layer.current.clearLayers()
    markers.forEach((mk) => L.marker([mk.lat, mk.lng], { icon: icon(mk), title: mk.label, keyboard: true }).bindPopup(mk.html).addTo(layer.current!))
  }, [markers])

  return (
    <div>
      <div ref={el} className="map-box" role="region" aria-label="Map of Junnar Taluka" />
      {failed && <p className="alert warn">Map tiles could not be loaded (offline or blocked). Use the list beside the map – it has the same information.</p>}
    </div>
  )
}
