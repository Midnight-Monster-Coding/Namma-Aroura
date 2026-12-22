import type { LanguageCode } from '../i18n/languages/registry'
import type { Place } from '../features/location/types'

/** Any language in the LanguageRegistry (English + the 22 Eighth Schedule languages). */
export type Language = LanguageCode
export type MachineryType =
  | 'tractor' | 'rotavator' | 'harvester' | 'sprayer' | 'seed_drill'
  | 'thresher' | 'cultivator' | 'plough' | 'water_tanker' | 'other'
export type Operation =
  | 'ploughing' | 'sowing' | 'harvesting' | 'spraying'
  | 'land_preparation' | 'transportation' | 'irrigation' | 'other'
export type Urgency = 'normal' | 'high' | 'emergency'
export type LandUnit = 'acre' | 'hectare'
export type RequestSource = 'browser_voice' | 'manual_web'
/**
 * NOTE: the old 'reviewing' status was removed – nothing in the app ever moved a request into it.
 * Legacy documents that still carry it are read as 'open' (see normalizeStatus).
 */
export type RequestStatus =
  | 'open' | 'quoted' | 'accepted'
  | 'scheduled' | 'in_progress' | 'completed' | 'cancelled'
export const normalizeStatus = (s: string): RequestStatus => (s === 'reviewing' ? 'open' : (s as RequestStatus))
/** Statuses in which no provider has been assigned and the request can still be claimed. */
export const UNASSIGNED_STATUSES: RequestStatus[] = ['open']

export type PlaceReview = 'pending' | 'resolved' | 'dismissed'

export interface LatLng { lat: number; lng: number }

/** Data a farmer supplies (voice or manual). Same shape for both paths. */
export interface NewRequestInput {
  source: RequestSource
  language: Language
  farmerName: string | null
  /** LGD administrative place (codes + names). `place.villageName` is also stored as `village` for old readers. */
  place: Place
  /** display name of the village (== place.villageName); kept for backward compatibility */
  village: string
  /** true when the village is a listed LGD village (== place.villageListed) */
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

export interface ServiceRequest extends Omit<NewRequestInput, 'place'> {
  id: string
  farmerUid: string
  /** null only for legacy documents written before LGD support – use placeOf() to derive one */
  place: Place | null
  /** set to 'pending' when the farmer reported a village that is not in the directory */
  placeReview?: PlaceReview | null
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
