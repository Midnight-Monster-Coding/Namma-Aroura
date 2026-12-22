import type { NewRequestInput } from '../../types/request'
import { MACHINERY, OPERATIONS } from '../../data/machineryCategories'
import { parseISODate, startOfDay, addDays } from '../../utils/dateUtils'
import { isLanguageCode } from '../../i18n/languages/registry'
import { isValidPlaceShape } from '../location/place'

/** Machine-readable validation codes; farmer-facing text comes from i18n keys `val.<code>`. */
export type ValCode =
  | 'place_required' | 'place_invalid' | 'village_mismatch' | 'machinery' | 'operation' | 'unit' | 'area' | 'area_large'
  | 'date_invalid' | 'date_past' | 'date_far' | 'urgency' | 'budget' | 'name_long' | 'consent' | 'source' | 'language'
export type ValidationErrors = Partial<Record<keyof NewRequestInput, ValCode>>

export const VAL_MESSAGES: Record<ValCode, string> = {
  place_required: 'Choose the place (state, district, sub-district and village)',
  place_invalid: 'The selected place is not valid',
  village_mismatch: 'Village name does not match the selected place',
  machinery: 'Choose machinery',
  operation: 'Choose the work to be done',
  unit: 'Choose acre or hectare',
  area: 'Land size must be above zero',
  area_large: 'Land size looks too large',
  date_invalid: 'Choose a valid date',
  date_past: 'Date is in the past',
  date_far: 'Date is too far away',
  urgency: 'Choose urgency',
  budget: 'Budget must be a positive amount',
  name_long: 'Name is too long',
  consent: 'Consent is required',
  source: 'Invalid source',
  language: 'Unsupported language',
}

/** Shared by the voice and manual paths and by the repository layer. */
export function validateNewRequest(r: Partial<NewRequestInput>, now: Date = new Date()): ValidationErrors {
  const e: ValidationErrors = {}
  if (!r.place) e.place = 'place_required'
  else if (!isValidPlaceShape(r.place)) e.place = 'place_invalid'
  else if (r.village !== undefined && r.village.trim() !== r.place.villageName.trim()) e.village = 'village_mismatch'
  else if (r.villageMatched !== undefined && r.villageMatched !== r.place.villageListed) e.villageMatched = 'village_mismatch'
  if (!r.machineryType || !MACHINERY.some((m) => m.id === r.machineryType)) e.machineryType = 'machinery'
  if (!r.operation || !OPERATIONS.some((o) => o.id === r.operation)) e.operation = 'operation'
  if (r.landUnit !== 'acre' && r.landUnit !== 'hectare') e.landUnit = 'unit'
  if (typeof r.landArea !== 'number' || !Number.isFinite(r.landArea) || r.landArea <= 0) e.landArea = 'area'
  else if (r.landUnit === 'acre' && r.landArea > 500) e.landArea = 'area_large'
  else if (r.landUnit === 'hectare' && r.landArea > 200) e.landArea = 'area_large'
  const d = r.requiredDate ? parseISODate(r.requiredDate) : null
  if (!d) e.requiredDate = 'date_invalid'
  else if (d.getTime() < startOfDay(now).getTime()) e.requiredDate = 'date_past'
  else if (d.getTime() > addDays(now, 365).getTime()) e.requiredDate = 'date_far'
  if (r.urgency !== 'normal' && r.urgency !== 'high' && r.urgency !== 'emergency') e.urgency = 'urgency'
  if (r.budgetAmount != null && (!Number.isFinite(r.budgetAmount) || r.budgetAmount <= 0 || r.budgetAmount > 5_000_000)) e.budgetAmount = 'budget'
  if (r.farmerName && r.farmerName.length > 60) e.farmerName = 'name_long'
  if (r.consentGiven !== true) e.consentGiven = 'consent'
  if (r.source !== 'browser_voice' && r.source !== 'manual_web') e.source = 'source'
  if (!isLanguageCode(r.language)) e.language = 'language'
  return e
}
export const isValidRequest = (r: Partial<NewRequestInput>, now?: Date) => Object.keys(validateNewRequest(r, now)).length === 0
export const firstValidationMessage = (e: ValidationErrors): string | undefined => { const c = Object.values(e)[0]; return c ? VAL_MESSAGES[c] : undefined }
