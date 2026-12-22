/** Pure analytics over live data (Firestore or demo store). Nothing here is hard-coded. */
import type { ServiceRequest, MachineryType } from '../../types/request'
import type { Equipment } from '../../types/equipment'
import type { UserProfile } from '../../types/provider'
import { MACHINERY } from '../../data/machineryCategories'
import { placeOf, shortPlaceLabel } from '../location/place'
import { monthKey, startOfDay, toISODate } from '../../utils/dateUtils'

export const UNFULFILLED: ServiceRequest['status'][] = ['open', 'quoted']

export function computeMetrics(requests: ServiceRequest[], equipment: Equipment[], providers: UserProfile[], now: Date = new Date()) {
  const today = toISODate(startOfDay(now))
  const unfulfilled = requests.filter((r) => UNFULFILLED.includes(r.status))
  return {
    totalRequests: requests.length,
    openRequests: requests.filter((r) => r.status === 'open').length,
    emergencyRequests: requests.filter((r) => r.urgency === 'emergency' && !['completed', 'cancelled'].includes(r.status)).length,
    completedServices: requests.filter((r) => r.status === 'completed').length,
    registeredProviders: providers.filter((p) => p.approvalStatus === 'approved').length,
    pendingProviders: providers.filter((p) => p.approvalStatus === 'pending').length,
    activeListings: equipment.filter((e) => e.availabilityStatus === 'available' && e.ownerApproved).length,
    unfulfilled: unfulfilled.length,
    overdue: unfulfilled.filter((r) => r.requiredDate < today).length,
  }
}

export function demandByCategory(requests: ServiceRequest[]) {
  const live = requests.filter((r) => r.status !== 'cancelled')
  return MACHINERY.map((m) => ({ name: m.label['en-IN'], id: m.id, requests: live.filter((r) => r.machineryType === m.id).length })).filter((x) => x.requests > 0)
}

/** Unfulfilled demand vs currently-available listings, per machinery category. */
export function demandVsSupply(requests: ServiceRequest[], equipment: Equipment[]) {
  return MACHINERY.map((m) => ({
    name: m.label['en-IN'], id: m.id as MachineryType,
    demand: requests.filter((r) => r.machineryType === m.id && UNFULFILLED.includes(r.status)).length,
    supply: equipment.filter((e) => e.machineryType === m.id && e.availabilityStatus === 'available' && e.ownerApproved).length,
  })).filter((x) => x.demand > 0 || x.supply > 0)
}

/** Demand per place, keyed by LGD village code (never by name: names repeat across districts). */
export function requestsByVillage(requests: ServiceRequest[]) {
  const m = new Map<string, { village: string; requests: number }>()
  requests.filter((r) => r.status !== 'cancelled').forEach((r) => {
    const p = placeOf(r)
    const key = p.villageListed ? `c${p.villageCode}` : `u${p.districtCode}:${p.subDistrictCode}:${p.villageName.trim().toLowerCase()}`
    const cur = m.get(key) ?? { village: shortPlaceLabel(p), requests: 0 }
    cur.requests += 1; m.set(key, cur)
  })
  return [...m.values()].sort((a, b) => b.requests - a.requests)
}

export function monthlyActivity(requests: ServiceRequest[], months = 6, now: Date = new Date()) {
  const keys: string[] = []
  for (let i = months - 1; i >= 0; i--) keys.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1).getTime()))
  return keys.map((k) => ({
    month: new Date(Number(k.slice(0, 4)), Number(k.slice(5)) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
    requests: requests.filter((r) => monthKey(r.createdAt) === k).length,
    completed: requests.filter((r) => r.status === 'completed' && monthKey(r.updatedAt) === k).length,
  }))
}

export function urgencyDistribution(requests: ServiceRequest[]) {
  const live = requests.filter((r) => r.status !== 'cancelled')
  return (['normal', 'high', 'emergency'] as const).map((u) => ({ name: u === 'high' ? 'Urgent' : u[0].toUpperCase() + u.slice(1), id: u, value: live.filter((r) => r.urgency === u).length }))
}
