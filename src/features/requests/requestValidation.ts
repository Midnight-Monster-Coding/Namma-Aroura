import type { NewRequestInput } from '../../types/request'
import { MACHINERY, OPERATIONS } from '../../data/machineryCategories'
import { parseISODate, startOfDay, addDays } from '../../utils/dateUtils'

export type ValidationErrors = Partial<Record<keyof NewRequestInput, string>>

/** Shared by the voice and manual paths and by the repository layer. */
export function validateNewRequest(r: Partial<NewRequestInput>, now: Date = new Date()): ValidationErrors {
  const e: ValidationErrors = {}
  if (!r.village || r.village.trim().length < 2 || r.village.length > 60) e.village = 'Village is required'
  if (!r.machineryType || !MACHINERY.some((m) => m.id === r.machineryType)) e.machineryType = 'Choose machinery'
  if (!r.operation || !OPERATIONS.some((o) => o.id === r.operation)) e.operation = 'Choose the work to be done'
  if (r.landUnit !== 'acre' && r.landUnit !== 'hectare') e.landUnit = 'Choose acre or hectare'
  if (typeof r.landArea !== 'number' || !Number.isFinite(r.landArea) || r.landArea <= 0) e.landArea = 'Land size must be above zero'
  else if (r.landUnit === 'acre' && r.landArea > 500) e.landArea = 'Land size looks too large'
  else if (r.landUnit === 'hectare' && r.landArea > 200) e.landArea = 'Land size looks too large'
  const d = r.requiredDate ? parseISODate(r.requiredDate) : null
  if (!d) e.requiredDate = 'Choose a valid date'
  else if (d.getTime() < startOfDay(now).getTime()) e.requiredDate = 'Date is in the past'
  else if (d.getTime() > addDays(now, 365).getTime()) e.requiredDate = 'Date is too far away'
  if (r.urgency !== 'normal' && r.urgency !== 'high' && r.urgency !== 'emergency') e.urgency = 'Choose urgency'
  if (r.budgetAmount != null && (!Number.isFinite(r.budgetAmount) || r.budgetAmount <= 0 || r.budgetAmount > 5_000_000)) e.budgetAmount = 'Budget must be a positive amount'
  if (r.farmerName && r.farmerName.length > 60) e.farmerName = 'Name is too long'
  if (r.consentGiven !== true) e.consentGiven = 'Consent is required'
  if (r.source !== 'browser_voice' && r.source !== 'manual_web') e.source = 'Invalid source'
  return e
}
export const isValidRequest = (r: Partial<NewRequestInput>, now?: Date) => Object.keys(validateNewRequest(r, now)).length === 0
