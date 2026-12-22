import { describe, it, expect } from 'vitest'
import { createDemoBackend, memoryStorage } from '../services/repositories/demoStore'
import { computeDemandGroups } from '../features/requests/demandGrouping'
import { matchRequestsForProvider } from '../features/requests/requestMatching'
import { requestsByVillage } from '../features/admin/adminService'
import { DEMO_PROVIDER, DEMO_ADMIN } from '../data/demoData'
import { legacyNameToPlace } from '../data/legacyJunnar'
import { villageArea } from '../features/location/place'
import { validateNewRequest } from '../features/requests/requestValidation'
import { StoreError } from '../services/repositories/types'
import type { NewRequestInput, ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import type { Place } from '../features/location/types'
import { buildDemoSeed } from '../data/demoData'

const NOW = new Date(2026, 11, 17, 10, 0, 0)
const first = <T,>(sub: (cb: (v: T) => void) => () => void) => new Promise<T>((res) => { const u = sub((v) => { queueMicrotask(() => u()); res(v) }) })
const karnataka: Place = { stateCode: 29, stateName: 'Karnataka', districtCode: 536, districtName: 'Dharwad', subDistrictCode: 5473, subDistrictName: 'Dharwad', villageCode: 602214, villageName: 'Agasanahalli', villageNameLocal: null, villageListed: true }
const input = (place: Place, o: Partial<NewRequestInput> = {}): NewRequestInput => ({
  source: 'manual_web', language: 'kn-IN', farmerName: null, place, village: place.villageName, villageMatched: place.villageListed, machineryType: 'tractor', operation: 'ploughing',
  landArea: 2, landUnit: 'acre', requiredDate: '2026-12-20', urgency: 'normal', budgetAmount: null, consentGiven: true, ...o,
})
// two DIFFERENT villages that share a name (same name, different district codes)
const wad1: Place = { stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar', villageCode: 900001, villageName: 'Wadgaon', villageNameLocal: null, villageListed: true }
const wad2: Place = { ...wad1, districtCode: 491, districtName: 'Satara', subDistrictCode: 4300, subDistrictName: 'Karad', villageCode: 900002 }

describe('requests carry LGD identifiers (manual and voice share one service)', () => {
  it('stores state/district/sub-district/village codes and names with the request', async () => {
    const { store } = createDemoBackend(memoryStorage(), () => NOW)
    const r = await store.createRequest(input(karnataka), 'f1', 'k1')
    expect(r.place).toEqual(karnataka); expect(r).toMatchObject({ village: 'Agasanahalli', villageMatched: true, placeReview: null, language: 'kn-IN' })
  })
  it('keeps the farmer language across submission', async () => {
    const { store } = createDemoBackend(memoryStorage(), () => NOW)
    for (const language of ['kn-IN', 'ta-IN', 'sat-IN', 'ur-IN'] as const) expect((await store.createRequest(input(karnataka, { language }), 'f1', `l-${language}`)).language).toBe(language)
  })
  it('rejects an inconsistent or missing place', async () => {
    const { store } = createDemoBackend(memoryStorage(), () => NOW)
    await expect(store.createRequest(input(karnataka, { village: 'Elsewhere' }), 'f', 'x1')).rejects.toBeInstanceOf(StoreError)
    await expect(store.createRequest({ ...input(karnataka), place: undefined } as never, 'f', 'x2')).rejects.toMatchObject({ code: 'invalid' })
    expect(validateNewRequest({ ...input(karnataka), language: 'xx-YY' as never }, NOW).language).toBe('language')
  })
  it('a village that is not listed is saved with code null and queued for admin review', async () => {
    const { store, auth } = createDemoBackend(memoryStorage(), () => NOW)
    const unlisted: Place = { ...karnataka, villageCode: null, villageListed: false, villageName: 'Newwadi', villageNameLocal: null }
    const r = await store.createRequest(input(unlisted), 'f1', 'u1')
    expect(r).toMatchObject({ villageMatched: false, placeReview: 'pending' }); expect(r.place!.villageCode).toBeNull()
    await auth.login(DEMO_ADMIN.email, DEMO_ADMIN.password)
    await store.reviewPlace('u1', 'resolved')
    const all = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'admin' }, cb))
    expect(all.find((x) => x.id === 'u1')!.placeReview).toBe('resolved')
    await expect(store.reviewPlace('u1', 'dismissed')).rejects.toMatchObject({ code: 'conflict' }) // only pending items can be reviewed
  })
  it("the retired 'reviewing' status no longer exists anywhere a request can be in", async () => {
    const seed = buildDemoSeed(NOW)
    expect(seed.requests.every((r) => (r.status as string) !== 'reviewing')).toBe(true)
  })
})

describe('demand aggregation and map keys use LGD codes, not names', () => {
  const R = (id: string, p: Place | null, o: Partial<ServiceRequest> = {}): ServiceRequest => ({
    id, farmerUid: id, farmerName: null, source: 'manual_web', language: 'mr-IN', village: p?.villageName ?? '', villageMatched: true, place: p, landmark: null, location: null,
    machineryType: 'tractor', operation: 'ploughing', landArea: 2, landUnit: 'acre', requiredDate: '2026-12-20', dateNote: null, urgency: 'normal', budgetAmount: null, budgetCurrency: 'INR', notes: null,
    status: 'open', assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null, declinedProviderUids: [], consentGiven: true, createdAt: 1, updatedAt: 1, ...o,
  })
  it('two requests for the SAME village (same code) are pooled', () => {
    expect(computeDemandGroups([R('a', wad1), R('b', wad1)])).toHaveLength(1)
  })
  it('identically named villages in different districts are NOT pooled', () => {
    expect(computeDemandGroups([R('a', wad1), R('b', wad2)])).toHaveLength(0)
  })
  it('unlisted villages pool only with the same name inside the same sub-district', () => {
    const u = (n: string, sub = 4187): Place => ({ ...wad1, villageCode: null, villageListed: false, villageName: n, subDistrictCode: sub })
    expect(computeDemandGroups([R('a', u('Newwadi')), R('b', u('newwadi '))])).toHaveLength(1)
    expect(computeDemandGroups([R('a', u('Newwadi')), R('b', u('Newwadi', 4999))])).toHaveLength(0)
    expect(computeDemandGroups([R('a', u('Newwadi')), R('b', wad1)])).toHaveLength(0)
  })
  it('admin demand-by-village keeps same-named villages apart', () => {
    const rows = requestsByVillage([R('a', wad1), R('b', wad2), R('c', wad2)])
    expect(rows).toHaveLength(2); expect(rows.map((r) => r.requests).sort()).toEqual([1, 2])
    expect(new Set(rows.map((r) => r.village)).size).toBe(2) // labels differ (district/sub-district shown)
  })
  it('legacy records (name only) still group correctly after on-read migration', () => {
    const legacy = (id: string, v: string) => R(id, null, { village: v, place: null })
    expect(computeDemandGroups([legacy('a', 'Junnar'), legacy('b', 'Junnar')])).toHaveLength(1)
  })
})

describe('provider workflow with LGD service areas', () => {
  it('registration stores home place and service areas; approval is required before quoting', async () => {
    const { store, auth } = createDemoBackend(memoryStorage(), () => NOW)
    await auth.registerProvider({ displayName: 'Gowda', businessName: 'Dharwad Agro', email: 'g@x.in', password: 'secret1', village: 'Agasanahalli', place: karnataka, phoneNumber: '9876543210', serviceArea: 'Dharwad', serviceAreas: [villageArea(karnataka)], description: '' })
    const [me] = (await first<import('../types/provider').UserProfile[]>((cb) => store.subscribeProfiles(cb))).filter((p) => p.email === 'g@x.in')
    expect(me.place).toEqual(karnataka); expect(me.serviceAreas).toHaveLength(1); expect(me.approvalStatus).toBe('pending')
    await expect(store.saveEquipment({ uid: me.uid, name: 'x' }, { machineryType: 'tractor', model: 'M', description: '', village: '', place: karnataka, serviceVillages: [], serviceAreas: [villageArea(karnataka)], rateAmount: 1, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null }))
      .rejects.toMatchObject({ code: 'permission' })
    await auth.login(DEMO_ADMIN.email, DEMO_ADMIN.password); await store.setApproval(me.uid, 'approved')
    await store.saveEquipment({ uid: me.uid, name: 'Gowda' }, { machineryType: 'tractor', model: 'M', description: '', village: '', place: karnataka, serviceVillages: [], serviceAreas: [{ ...villageArea(karnataka), level: 'subDistrict', villageCode: null, villageName: null }], rateAmount: 800, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null })
    const eq = (await first<Equipment[]>((cb) => store.subscribeEquipment({ role: 'owner', uid: me.uid }, cb)))[0]
    expect(eq.village).toBe('Agasanahalli') // name fields are kept in sync for old readers
    await expect(store.saveEquipment({ uid: me.uid, name: 'x' }, { ...eq, serviceAreas: [] } as never)).rejects.toMatchObject({ code: 'invalid' })
  })
  it('a Dharwad request reaches the Dharwad provider by sub-district coverage, and not the Junnar provider', async () => {
    const { store } = createDemoBackend(memoryStorage(), () => NOW)
    const r = await store.createRequest(input(karnataka, { requiredDate: '2026-12-25' }), 'f9', 'k9')
    const all = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'admin' }, cb))
    const eqs = await first<Equipment[]>((cb) => store.subscribeEquipment({ role: 'all' }, cb))
    const dharwad = eqs.find((e) => e.id === 'demo-eq-9')!
    const m = matchRequestsForProvider(all, [dharwad], dharwad.ownerUid).find((x) => x.request.id === r.id)
    expect(m).toBeTruthy(); expect(m!.reasons.join(' ')).toMatch(/Same village|sub-district/)
    const junnarEq = eqs.filter((e) => e.ownerUid === DEMO_PROVIDER.uid)
    const far = matchRequestsForProvider(all, junnarEq, DEMO_PROVIDER.uid).find((x) => x.request.id === r.id)
    expect(far?.reasons.join(' ') ?? 'Outside your service areas').toMatch(/Outside your service areas/)
    expect(far?.reasons.join(' ') ?? '').not.toMatch(/Same village|is in your service areas|Same sub-district|Same district/)
  })
})

describe('old browser data is migrated, not lost', () => {
  it('pre-LGD localStorage state loads with places derived and nothing dropped', () => {
    const storage = memoryStorage()
    const seed = buildDemoSeed(NOW)
    const old = { ...seed, requests: seed.requests.map(({ place: _p, placeReview: _r, ...rest }) => ({ ...rest, status: rest.id === 'demo-req-1' ? 'reviewing' : rest.status })), equipment: seed.equipment.map(({ place: _p, serviceAreas: _a, ...rest }) => rest), profiles: seed.profiles.map(({ place: _p, serviceAreas: _a, ...rest }) => rest) }
    storage.setItem('namma-aroura-demo-v1', JSON.stringify(old))
    const { store } = createDemoBackend(storage, () => NOW)
    return first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'admin' }, cb)).then((rs) => {
      expect(rs.length).toBe(seed.requests.length)
      expect(rs.every((r) => !!r.place)).toBe(true)
      expect(rs.find((r) => r.id === 'demo-req-1')!.status).toBe('open')
      expect(legacyNameToPlace('Junnar').villageCode).toBe(rs.find((r) => r.village === 'Junnar')!.place!.villageCode)
    })
  })
})
