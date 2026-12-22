import { describe, it, expect } from 'vitest'
import type { ServiceRequest } from '../../types/request'
import type { Equipment } from '../../types/equipment'
import { computeDemandGroups, areRelated, nearbyFarmerCount, groupForRequest } from './demandGrouping'
import { matchRequestToEquipment, matchRequestsForProvider, isAvailableOn } from './requestMatching'
import { validateNewRequest } from './requestValidation'
import { legacyNameToPlace } from '../../data/legacyJunnar'
import { villageArea } from '../location/place'

const base: ServiceRequest = {
  id: 'r1', farmerUid: 'f1', farmerName: null, source: 'manual_web', language: 'en-IN', village: 'Junnar', villageMatched: true, place: legacyNameToPlace('Junnar'),
  landmark: null, location: null, machineryType: 'tractor', operation: 'ploughing', landArea: 2, landUnit: 'acre',
  requiredDate: '2026-12-20', dateNote: null, urgency: 'normal', budgetAmount: null, budgetCurrency: 'INR', notes: null,
  status: 'open', assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null, declinedProviderUids: [],
  consentGiven: true, createdAt: 1, updatedAt: 1,
}
const R = (o: Partial<ServiceRequest>): ServiceRequest => { const village = o.village ?? base.village; return { ...base, village, place: legacyNameToPlace(village), ...o } }
const eq: Equipment = {
  id: 'e1', ownerUid: 'p1', ownerName: 'Test Agro', ownerApproved: true, machineryType: 'tractor', model: 'Test 45HP', description: '', village: 'Junnar', place: legacyNameToPlace('Junnar'), serviceVillages: ['Otur'], serviceAreas: [villageArea(legacyNameToPlace('Otur'))],
  rateAmount: 800, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null, createdAt: 1, updatedAt: 1,
}

describe('community demand grouping', () => {
  it('groups same machinery+operation, nearby villages and close dates', () => {
    const g = computeDemandGroups([R({ id: 'a' }), R({ id: 'b', village: 'Junnar' }), R({ id: 'c', village: 'Otur', requiredDate: '2026-12-22' })])
    expect(g).toHaveLength(1)
    expect(g[0].requests.map((r) => r.id).sort()).toEqual(['a', 'b', 'c'])
    expect(g[0].totalAreaAcres).toBe(6)
    expect(nearbyFarmerCount(groupForRequest(g, 'a'))).toBe(2)
  })
  it('does not combine unrelated requests', () => {
    expect(computeDemandGroups([R({ id: 'a' }), R({ id: 'b', machineryType: 'harvester', operation: 'harvesting' })])).toHaveLength(0)
    expect(computeDemandGroups([R({ id: 'a' }), R({ id: 'b', operation: 'sowing' })])).toHaveLength(0)
    expect(computeDemandGroups([R({ id: 'a' }), R({ id: 'b', requiredDate: '2026-12-30' })])).toHaveLength(0)
    expect(computeDemandGroups([R({ id: 'a' }), R({ id: 'b', village: 'Rajuri' })])).toHaveLength(0) // too far apart
  })
  it('never assumes proximity for unknown villages', () => {
    expect(areRelated(R({ id: 'a', village: 'Foo' }), R({ id: 'b', village: 'Bar' }))).toBe(false)
    expect(areRelated(R({ id: 'a', village: 'Foo' }), R({ id: 'b', village: 'foo' }))).toBe(true)
  })
  it('ignores assigned / completed / cancelled requests', () => {
    expect(computeDemandGroups([R({ id: 'a' }), R({ id: 'b', status: 'accepted' }), R({ id: 'c', status: 'cancelled' })])).toHaveLength(0)
  })
  it('converts hectares to acres', () => {
    const g = computeDemandGroups([R({ id: 'a', landArea: 1, landUnit: 'hectare' }), R({ id: 'b', landArea: 1, landUnit: 'acre' })])
    expect(g[0].totalAreaAcres).toBe(3.5)
  })
})

describe('request matching', () => {
  it('requires the same machinery category', () => {
    expect(matchRequestToEquipment(R({ machineryType: 'harvester', operation: 'harvesting' }), eq)).toBeNull()
    expect(matchRequestToEquipment(R({}), eq)).not.toBeNull()
  })
  it('scores same village above service-village above distant, and urgency adds priority', () => {
    const same = matchRequestToEquipment(R({}), eq)!
    const served = matchRequestToEquipment(R({ village: 'Otur' }), eq)!
    const far = matchRequestToEquipment(R({ village: 'Rajuri' }), eq)!
    expect(same.score).toBeGreaterThan(served.score)
    expect(served.score).toBeGreaterThan(far.score)
    expect(matchRequestToEquipment(R({ urgency: 'emergency' }), eq)!.score).toBeGreaterThan(same.score)
  })
  it('does not invent distance for unknown villages', () => {
    const far = { stateCode: 29, stateName: 'Karnataka', districtCode: 536, districtName: 'Dharwad', subDistrictCode: 5473, subDistrictName: 'Dharwad', villageCode: 602214, villageName: 'Agasanahalli', villageNameLocal: null, villageListed: true }
    const m = matchRequestToEquipment(R({ village: 'Agasanahalli', place: far }), eq)!
    expect(m.distanceKm).toBeNull()
    expect(m.reasons.join(' ')).toMatch(/distance unknown/i)
    expect(m.reasons.join(' ')).not.toMatch(/About \d+ km/)
  })
  it('honours availability and date window', () => {
    expect(isAvailableOn({ ...eq, availableFrom: '2026-12-25' }, '2026-12-20')).toBe(false)
    expect(isAvailableOn({ ...eq, availableUntil: '2026-12-19' }, '2026-12-20')).toBe(false)
    expect(isAvailableOn({ ...eq, availabilityStatus: 'unavailable' }, '2026-12-20')).toBe(false)
    expect(isAvailableOn(eq, '2026-12-20')).toBe(true)
  })
  it('provider list: sorted, excludes declined/assigned and unavailable equipment', () => {
    const reqs = [R({ id: 'low' }), R({ id: 'urgent', urgency: 'emergency' }), R({ id: 'taken', assignedProviderUid: 'p2', status: 'quoted' }), R({ id: 'declined', declinedProviderUids: ['p1'] }), R({ id: 'wrong', machineryType: 'sprayer', operation: 'spraying' })]
    const res = matchRequestsForProvider(reqs, [eq], 'p1')
    expect(res.map((m) => m.request.id)).toEqual(['urgent', 'low'])
    expect(matchRequestsForProvider(reqs, [{ ...eq, availabilityStatus: 'unavailable' }], 'p1')).toHaveLength(0)
    expect(matchRequestsForProvider(reqs, [{ ...eq, ownerUid: 'other' }], 'p1')).toHaveLength(0)
  })
})

describe('request validation', () => {
  const ok = { source: 'browser_voice', language: 'mr-IN', farmerName: null, village: 'Junnar', villageMatched: true, place: legacyNameToPlace('Junnar'), machineryType: 'tractor', operation: 'ploughing', landArea: 1.5, landUnit: 'acre', requiredDate: '2026-12-20', urgency: 'high', budgetAmount: null, consentGiven: true } as const
  const now = new Date(2026, 11, 17)
  it('accepts a complete request', () => expect(validateNewRequest(ok, now)).toEqual({}))
  it('flags problems', () => {
    expect(validateNewRequest({ ...ok, landArea: 0 }, now).landArea).toBeTruthy()
    expect(validateNewRequest({ ...ok, requiredDate: '2026-12-01' }, now).requiredDate).toBeTruthy()
    expect(validateNewRequest({ ...ok, village: '' }, now).village).toBeTruthy()
    expect(validateNewRequest({ ...ok, consentGiven: false as any }, now).consentGiven).toBeTruthy()
    expect(validateNewRequest({ ...ok, budgetAmount: -5 }, now).budgetAmount).toBeTruthy()
  })
})
