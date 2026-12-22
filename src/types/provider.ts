import type { Place, ServiceArea } from '../features/location/types'
export type Role = 'provider' | 'admin'
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended'

export interface UserProfile {
  uid: string
  displayName: string
  email: string
  role: Role
  village: string
  /** LGD home place (legacy documents may not have one) */
  place?: Place | null
  businessName: string
  phoneNumber: string
  /** legacy free-text service area */
  serviceArea: string
  /** LGD service areas (district / sub-district / village) */
  serviceAreas?: ServiceArea[]
  description: string
  approvalStatus: ApprovalStatus
  createdAt: number
  isDemo?: boolean
}
export interface ProviderRegistrationInput {
  displayName: string
  businessName: string
  email: string
  password: string
  village: string
  place: Place
  phoneNumber: string
  serviceArea: string
  serviceAreas: ServiceArea[]
  description: string
}
