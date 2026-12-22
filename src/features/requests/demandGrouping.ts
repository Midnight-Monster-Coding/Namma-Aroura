import type { ServiceRequest } from '../../types/request'
import { daysBetween } from '../../utils/dateUtils'
import { placeDistanceKm } from '../../utils/distanceUtils'
import { placeOf, samePlace, shortPlaceLabel } from '../location/place'

export interface DemandGroup {
  id: string
  machineryType: ServiceRequest['machineryType']
  operation: ServiceRequest['operation']
  requests: ServiceRequest[]
  villages: string[]
  dateFrom: string
  dateTo: string
  totalAreaAcres: number
  hasEmergency: boolean
}

export const GROUP_MAX_KM = 12 // villages within this distance of each other can pool
export const GROUP_MAX_DATE_GAP_DAYS = 3
/** Only requests that no provider has been assigned to can be pooled. */
export const POOLABLE_STATUSES: ServiceRequest['status'][] = ['open']

export const toAcres = (area: number, unit: 'acre' | 'hectare') => (unit === 'hectare' ? area * 2.47105 : area)

/**
 * Requests pool only when they are for the SAME LGD village (codes, never names) or when both villages have
 * known coordinates within GROUP_MAX_KM. Two villages that merely share a name are different places, and an
 * unknown distance never implies proximity.
 */
function sameArea(a: ServiceRequest, b: ServiceRequest): boolean {
  const pa = placeOf(a); const pb = placeOf(b)
  if (samePlace(pa, pb)) return true
  const d = placeDistanceKm(pa, pb)
  return d !== null && d <= GROUP_MAX_KM
}

export function areRelated(a: ServiceRequest, b: ServiceRequest): boolean {
  return (
    a.machineryType === b.machineryType &&
    a.operation === b.operation &&
    Math.abs(daysBetween(a.requiredDate, b.requiredDate)) <= GROUP_MAX_DATE_GAP_DAYS &&
    sameArea(a, b)
  )
}

/**
 * Client-side clustering (no Cloud Functions). Connected components over the "related" relation,
 * then groups with fewer than two requests are dropped. A group is only a *potential* shared-demand
 * opportunity: nothing is booked or confirmed by grouping.
 */
export function computeDemandGroups(requests: ServiceRequest[]): DemandGroup[] {
  const pool = requests.filter((r) => POOLABLE_STATUSES.includes(r.status))
  const parent = pool.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++) if (areRelated(pool[i], pool[j])) parent[find(i)] = find(j)

  const buckets = new Map<number, ServiceRequest[]>()
  pool.forEach((r, i) => {
    const k = find(i)
    buckets.set(k, [...(buckets.get(k) ?? []), r])
  })
  return [...buckets.values()]
    .filter((g) => g.length >= 2)
    .map((g) => {
      const dates = g.map((r) => r.requiredDate).sort()
      const ids = g.map((r) => r.id).sort()
      return {
        id: `grp-${ids.join('-').slice(0, 40)}`,
        machineryType: g[0].machineryType,
        operation: g[0].operation,
        requests: g,
        villages: [...new Set(g.map((r) => shortPlaceLabel(placeOf(r))))],
        dateFrom: dates[0],
        dateTo: dates[dates.length - 1],
        totalAreaAcres: Math.round(g.reduce((s, r) => s + toAcres(r.landArea, r.landUnit), 0) * 10) / 10,
        hasEmergency: g.some((r) => r.urgency === 'emergency'),
      }
    })
    .sort((a, b) => b.requests.length - a.requests.length)
}

export function groupForRequest(groups: DemandGroup[], requestId: string): DemandGroup | undefined {
  return groups.find((g) => g.requests.some((r) => r.id === requestId))
}
/** Number of OTHER farmers pooled with this request. */
export const nearbyFarmerCount = (g: DemandGroup | undefined) => (g ? g.requests.length - 1 : 0)
