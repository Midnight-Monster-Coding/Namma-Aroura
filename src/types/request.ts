export type Language = 'mr-IN' | 'hi-IN' | 'en-IN' | 'kn-IN' | 'bn-IN'
export type MachineryType =
  | 'tractor' | 'rotavator' | 'harvester' | 'sprayer' | 'seed_drill'
  | 'thresher' | 'cultivator' | 'plough' | 'water_tanker' | 'other'
export type Operation =
  | 'ploughing' | 'sowing' | 'harvesting' | 'spraying'
  | 'land_preparation' | 'transportation' | 'irrigation' | 'other'
export type Urgency = 'normal' | 'high' | 'emergency'
export type LandUnit = 'acre' | 'hectare'
export type RequestSource = 'browser_voice' | 'manual_web'
export type RequestStatus =
  | 'open' | 'reviewing' | 'quoted' | 'accepted'
  | 'scheduled' | 'in_progress' | 'completed' | 'cancelled'

export interface LatLng { lat: number; lng: number }

/** Data a farmer supplies (voice or manual). Same shape for both paths. */
export interface NewRequestInput {
  source: RequestSource
  language: Language
  farmerName: string | null
  village: string
  villageMatched: boolean
  landmark?: string | null
  machineryType: MachineryType
  operation: Operation
  landArea: number
  landUnit: LandUnit
  requiredDate: string // YYYY-MM-DD
  dateNote?: 'within_few_days' | null
  urgency: Urgency
  budgetAmount: number | null
  notes?: string | null
  consentGiven: boolean
}

export interface ServiceRequest extends NewRequestInput {
  id: string
  farmerUid: string
  location: LatLng | null
  budgetCurrency: 'INR'
  status: RequestStatus
  assignedProviderUid: string | null
  assignedProviderName: string | null
  providerQuoteAmount: number | null
  providerQuoteMessage: string | null
  declinedProviderUids: string[]
  createdAt: number
  updatedAt: number
  /** true only for seeded sample records (demo mode) */
  isDemo?: boolean
}

export interface Feedback {
  id: string
  requestId: string
  farmerUid: string
  providerUid: string
  rating: number
  comment: string | null
  createdAt: number
}
