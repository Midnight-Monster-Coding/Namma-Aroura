/**
 * Migration of legacy (pre-LGD) records, which only stored a village NAME, to the LGD place model.
 * Pure functions: used when loading old demo data from localStorage, when reading old Firestore documents,
 * and by scripts/migrate-firestore-places.mjs. Existing fields are never deleted or overwritten.
 */
import type { Equipment } from '../../types/equipment'
import type { UserProfile } from '../../types/provider'
import type { ServiceRequest } from '../../types/request'
import { normalizeStatus } from '../../types/request'
import { legacyNameToPlace } from '../../data/legacyJunnar'
import { villageArea } from './place'
import type { ServiceArea } from './types'

const namesFromCsv = (csv: string) => csv.split(',').map((x) => x.trim()).filter(Boolean)

export function migrateRequest(r: ServiceRequest): ServiceRequest {
  const status = normalizeStatus(r.status as string)
  if (r.place) return status === r.status ? r : { ...r, status }
  const place = legacyNameToPlace(r.village)
  return { ...r, status, place, village: place.villageName, villageMatched: place.villageListed, placeReview: place.villageListed ? null : 'pending' }
}

export function migrateEquipment(e: Equipment): Equipment {
  if (e.place && e.serviceAreas) return e
  const place = e.place ?? legacyNameToPlace(e.village)
  const serviceAreas: ServiceArea[] = e.serviceAreas ?? (e.serviceVillages ?? []).map((n) => villageArea(legacyNameToPlace(n)))
  return { ...e, place, village: place.villageName, serviceAreas }
}

export function migrateProfile(p: UserProfile): UserProfile {
  if (p.place && p.serviceAreas) return p
  const place = p.place ?? (p.village ? legacyNameToPlace(p.village) : null)
  const serviceAreas = p.serviceAreas ?? namesFromCsv(p.serviceArea ?? '').map((n) => villageArea(legacyNameToPlace(n)))
  return { ...p, place, serviceAreas }
}

export const needsMigration = (r: { place?: unknown }) => !r.place
