import type { MachineryType } from './request'
import type { Place, ServiceArea } from '../features/location/types'
export type RateUnit = 'acre' | 'hour' | 'day' | 'trip'
export type AvailabilityStatus = 'available' | 'unavailable'

export interface Equipment {
  id: string
  ownerUid: string
  /** business name, denormalised so farmers never need to read provider profiles */
  ownerName: string
  /** denormalised approval flag; farmers only see listings where this is true */
  ownerApproved: boolean
  machineryType: MachineryType
  model: string
  description: string
  /** display name of the home village (== place.villageName); kept for old readers */
  village: string
  /** LGD home place; null only for legacy documents (use placeOf) */
  place?: Place | null
  /** legacy: service village NAMES. New records also fill this for old readers but matching uses serviceAreas */
  serviceVillages: string[]
  /** districts / sub-districts / villages this machine will travel to (LGD codes) */
  serviceAreas?: ServiceArea[]
  rateAmount: number
  rateUnit: RateUnit
  availabilityStatus: AvailabilityStatus
  /** optional availability window (YYYY-MM-DD); null = no limit */
  availableFrom: string | null
  availableUntil: string | null
  createdAt: number
  updatedAt: number
  isDemo?: boolean
}
export type EquipmentInput = Omit<Equipment, 'id' | 'ownerUid' | 'ownerName' | 'ownerApproved' | 'createdAt' | 'updatedAt' | 'isDemo' | 'place' | 'serviceAreas'> & { place: Place; serviceAreas: ServiceArea[] }
