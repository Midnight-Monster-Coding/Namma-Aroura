import type { LatLng } from '../types/request'
import type { Place } from '../features/location/types'
import { demoCentre } from '../features/location/place'

/** Great-circle distance in km (haversine). */
export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371
  const toRad = (x: number) => (x * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

/**
 * Distance between two places using the ONLY coordinates the project has (the demo's hand-entered, approximate
 * village centres, keyed by LGD village code). Returns null when either place has no coordinates – callers must
 * then rely on administrative matching (same village / sub-district / district) and must NOT invent a distance.
 */
export function placeDistanceKm(a: Place | null | undefined, b: Place | null | undefined): number | null {
  const ca = demoCentre(a); const cb = demoCentre(b)
  return ca && cb ? haversineKm(ca, cb) : null
}

export const isValidCoord = (p: LatLng | null | undefined): p is LatLng =>
  !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
