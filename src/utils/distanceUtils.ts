import type { LatLng } from '../types/request'
import { findVillageByName } from '../data/villageData'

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
 * Distance between two villages using the hand-maintained village-center dataset.
 * Returns null if either village is not in the dataset – callers must then fall back
 * to name-based matching and must NOT invent a distance.
 */
export function villageDistanceKm(a: string, b: string): number | null {
  const va = findVillageByName(a)
  const vb = findVillageByName(b)
  if (!va || !vb) return null
  return haversineKm({ lat: va.lat, lng: va.lng }, { lat: vb.lat, lng: vb.lng })
}

export const isValidCoord = (p: LatLng | null | undefined): p is LatLng =>
  !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180
