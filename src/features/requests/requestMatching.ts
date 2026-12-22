import type { Operation, ServiceRequest, Urgency } from '../../types/request'
import type { Equipment } from '../../types/equipment'
import { MACHINERY } from '../../data/machineryCategories'
import { placeDistanceKm } from '../../utils/distanceUtils'
import { bestCoverage, placeOf, sameVillage as samePlaceVillage } from '../location/place'

export interface MatchResult {
  request: ServiceRequest
  equipment: Equipment
  score: number
  reasons: string[]
  /** distance between village centres, or null when unknown (never invented) */
  distanceKm: number | null
  availableOnDate: boolean
}

const URGENCY_BONUS: Record<Urgency, number> = { normal: 0, high: 8, emergency: 16 }

export function operationCompatible(machinery: Equipment['machineryType'], op: Operation): boolean {
  const m = MACHINERY.find((x) => x.id === machinery)
  if (!m) return false
  if (op === 'other' || machinery === 'other') return true
  return m.operations.includes(op)
}

export function isAvailableOn(e: Equipment, isoDate: string): boolean {
  if (e.availabilityStatus !== 'available') return false
  if (e.availableFrom && isoDate < e.availableFrom) return false
  if (e.availableUntil && isoDate > e.availableUntil) return false
  return true
}

/** Match one request to one equipment listing. Returns null if the machinery category does not match. */
export function matchRequestToEquipment(r: ServiceRequest, e: Equipment): MatchResult | null {
  if (e.machineryType !== r.machineryType) return null // hard requirement
  const reasons = ['Machinery category matches']
  let score = 40

  if (operationCompatible(e.machineryType, r.operation)) { score += 15; reasons.push('Suitable for this operation') } else { score -= 10; reasons.push('Operation may not suit this machine') }

  const availableOnDate = isAvailableOn(e, r.requiredDate)
  if (availableOnDate) { score += 20; reasons.push('Listed as available on the required date') }
  else reasons.push(e.availabilityStatus === 'available' ? 'Outside your availability window' : 'Marked unavailable')

  // Location is matched by LGD codes only – never by village name, because names repeat across India.
  const rp = placeOf(r); const ep = placeOf(e)
  const dist = placeDistanceKm(ep, rp)
  const cover = bestCoverage(e.serviceAreas, rp)
  if (samePlaceVillage(ep, rp)) { score += 20; reasons.push('Same village') }
  else if (cover === 3) { score += 17; reasons.push('Village is in your service areas') }
  else if (cover === 2) { score += 14; reasons.push('Same sub-district as one of your service areas') }
  else if (cover === 1) { score += 8; reasons.push('Same district as one of your service areas') }
  else if (dist !== null && dist <= 10) { score += 12; reasons.push(`About ${Math.round(dist)} km between village centres (approximate)`) }
  else if (dist !== null && dist <= 25) { score += 5; reasons.push(`About ${Math.round(dist)} km between village centres (approximate)`) }
  else if (ep.subDistrictCode === rp.subDistrictCode && ep.districtCode === rp.districtCode) { score += 6; reasons.push('Same sub-district') }
  else if (ep.districtCode === rp.districtCode && ep.stateCode === rp.stateCode) { score += 2; reasons.push('Same district') }
  else reasons.push('Outside your service areas – distance unknown')

  score += URGENCY_BONUS[r.urgency]
  if (r.urgency !== 'normal') reasons.push(r.urgency === 'emergency' ? 'Emergency priority' : 'Urgent priority')

  return { request: r, equipment: e, score, reasons, distanceKm: dist, availableOnDate }
}

export const CLAIMABLE_STATUSES: ServiceRequest['status'][] = ['open']

/**
 * Requests a provider could respond to, best match first. Only unassigned requests the provider has
 * not declined; relevance requires at least one equipment listing with the same category that is
 * available (so unavailable machines never surface a request as actionable).
 */
export function matchRequestsForProvider(requests: ServiceRequest[], equipment: Equipment[], providerUid: string): MatchResult[] {
  const out: MatchResult[] = []
  for (const r of requests) {
    if (!CLAIMABLE_STATUSES.includes(r.status)) continue
    if (r.assignedProviderUid) continue
    if (r.declinedProviderUids?.includes(providerUid)) continue
    let best: MatchResult | null = null
    for (const e of equipment) {
      if (e.ownerUid !== providerUid) continue
      if (e.availabilityStatus !== 'available') continue
      const m = matchRequestToEquipment(r, e)
      if (m && (!best || m.score > best.score)) best = m
    }
    if (best) out.push(best)
  }
  return out.sort((a, b) => b.score - a.score || a.request.requiredDate.localeCompare(b.request.requiredDate))
}
