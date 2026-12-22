import type { Place, ServiceArea } from './types'
import { legacyNameToPlace, DEMO_CENTRES } from '../../data/legacyJunnar'
import { normName } from './search'

export const placeLabel = (p: Place | null | undefined, fallback = '') =>
  p ? `${p.villageName}, ${p.subDistrictName}, ${p.districtName}, ${p.stateName}` : fallback
export const shortPlaceLabel = (p: Place | null | undefined, fallback = '') => (p ? `${p.villageName} (${p.subDistrictName}, ${p.districtName})` : fallback)

/** Structural check only (the dataset check is async: verifyChain in locationService). */
export function isValidPlaceShape(p: unknown): p is Place {
  if (!p || typeof p !== 'object') return false
  const x = p as Record<string, unknown>
  const num = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0
  const str = (v: unknown, max = 120) => typeof v === 'string' && v.trim().length >= 1 && v.length <= max
  if (!num(x.stateCode) || !num(x.districtCode) || !num(x.subDistrictCode)) return false
  if (!str(x.stateName) || !str(x.districtName) || !str(x.subDistrictName) || !str(x.villageName, 80)) return false
  if (typeof x.villageListed !== 'boolean') return false
  if (x.villageListed) return num(x.villageCode)
  return x.villageCode === null
}

/** Records written before LGD support only have a village name: derive a place (Junnar demo data only). */
export function placeOf(r: { place?: Place | null; village: string }): Place {
  return r.place ?? legacyNameToPlace(r.village)
}

export const sameVillage = (a: Place, b: Place) =>
  a.villageListed && b.villageListed && a.villageCode === b.villageCode && a.villageCode !== null
/** Unlisted villages may only be treated as "the same place" if state, sub-district and typed name all agree. */
export const sameUnlistedVillage = (a: Place, b: Place) =>
  !a.villageListed && !b.villageListed && a.subDistrictCode === b.subDistrictCode && a.districtCode === b.districtCode && normName(a.villageName) === normName(b.villageName)
export const samePlace = (a: Place, b: Place) => sameVillage(a, b) || sameUnlistedVillage(a, b)

export function areaLabel(a: ServiceArea): string {
  if (a.level === 'district') return `${a.districtName} (whole district), ${a.stateName}`
  if (a.level === 'subDistrict') return `${a.subDistrictName} (whole sub-district), ${a.districtName}`
  return `${a.villageName}, ${a.subDistrictName}, ${a.districtName}`
}
export const areaKey = (a: ServiceArea) => `${a.level}:${a.stateCode}:${a.districtCode}:${a.subDistrictCode ?? ''}:${a.villageCode ?? ''}`

/** How well does a service area cover a place? 3 village, 2 sub-district, 1 district, 0 none. Codes only – never names. */
export function areaCoverage(a: ServiceArea, p: Place): 0 | 1 | 2 | 3 {
  if (a.stateCode !== p.stateCode || a.districtCode !== p.districtCode) return 0
  if (a.level === 'district') return 1
  if (a.subDistrictCode !== p.subDistrictCode) return 0
  if (a.level === 'subDistrict') return 2
  return p.villageListed && a.villageCode !== null && a.villageCode === p.villageCode ? 3 : 0
}
export const bestCoverage = (areas: ServiceArea[] | undefined, p: Place) => (areas ?? []).reduce<0 | 1 | 2 | 3>((m, a) => Math.max(m, areaCoverage(a, p)) as 0 | 1 | 2 | 3, 0)

/** Convert a place into the matching "village" service area. */
export const villageArea = (p: Place): ServiceArea => ({
  level: 'village', stateCode: p.stateCode, stateName: p.stateName, districtCode: p.districtCode, districtName: p.districtName,
  subDistrictCode: p.subDistrictCode, subDistrictName: p.subDistrictName, villageCode: p.villageCode, villageName: p.villageName,
})

/** Coordinates only exist for the demo's hand-entered village centres. Returns null otherwise – never invented. */
export function demoCentre(p: Place | null | undefined): { lat: number; lng: number } | null {
  return p && p.villageCode != null ? DEMO_CENTRES[p.villageCode] ?? null : null
}
