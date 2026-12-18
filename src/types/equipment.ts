import type { MachineryType } from './request'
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
  village: string
  serviceVillages: string[]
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
export type EquipmentInput = Omit<Equipment, 'id' | 'ownerUid' | 'ownerName' | 'ownerApproved' | 'createdAt' | 'updatedAt' | 'isDemo'>
