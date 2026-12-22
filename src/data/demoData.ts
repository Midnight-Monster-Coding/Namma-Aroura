/**
 * SAMPLE DATA – fictional farmers and providers for demonstration only.
 * Nothing here is a real person, a real machine or a measured agricultural outcome.
 * Seeds are only ever loaded in DEMO MODE and are tagged isDemo=true.
 */
import type { Feedback, ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import type { UserProfile } from '../types/provider'
import { addDays, toISODate } from '../utils/dateUtils'
import type { Place, ServiceArea } from '../features/location/types'
import { legacyNameToPlace } from './legacyJunnar'
import { villageArea } from '../features/location/place'

/** Real LGD places outside Junnar (codes verified against the imported directory) to show the platform is India-wide. */
const OTHER: Record<string, Place> = {
  Agasanahalli: { stateCode: 29, stateName: 'Karnataka', districtCode: 536, districtName: 'Dharwad', subDistrictCode: 5473, subDistrictName: 'Dharwad', villageCode: 602214, villageName: 'Agasanahalli', villageNameLocal: null, villageListed: true },
  Arshanpalle: { stateCode: 36, stateName: 'Telangana', districtCode: 522, districtName: 'Warangal', subDistrictCode: 4692, subDistrictName: 'Nallabelli', villageCode: 578089, villageName: 'Arshanpalle', villageNameLocal: 'అర్షన్ పల్లి', villageListed: true },
  'Adambai North': { stateCode: 33, stateName: 'Tamil Nadu', districtCode: 586, districtName: 'Thanjavur', subDistrictCode: 5816, subDistrictName: 'Pattukkottai', villageCode: 638995, villageName: 'Adambai North', villageNameLocal: null, villageListed: true },
}
const placeFor = (name: string): Place => OTHER[name] ?? legacyNameToPlace(name)
const areasFromNames = (names: string[]): ServiceArea[] => names.map((n) => villageArea(placeFor(n)))

export const DEMO_PROVIDER = { uid: 'demo-provider-patil', email: 'provider@nammaaroura.demo', password: 'demo1234' }
export const DEMO_PROVIDER2 = { uid: 'demo-provider-jadhav', email: 'provider2@nammaaroura.demo', password: 'demo1234' }
export const DEMO_ADMIN = { uid: 'demo-admin', email: 'admin@nammaaroura.demo', password: 'demo1234' }

const DAY = 86400000

export function buildDemoSeed(now: Date = new Date()) {
  const t = now.getTime()
  const d = (n: number) => toISODate(addDays(now, n))
  const baseProfiles: Omit<UserProfile, 'place' | 'serviceAreas'>[] = [
    { uid: DEMO_PROVIDER.uid, displayName: 'Sample Owner – Patil', email: DEMO_PROVIDER.email, role: 'provider', village: 'Junnar', businessName: 'Patil Agro Services (sample)', phoneNumber: '0000000000', serviceArea: 'Junnar, Otur, Ozar', description: 'Sample provider for demonstration', approvalStatus: 'approved', createdAt: t - 90 * DAY, isDemo: true },
    { uid: DEMO_PROVIDER2.uid, displayName: 'Sample Owner – Jadhav', email: DEMO_PROVIDER2.email, role: 'provider', village: 'Narayangaon', businessName: 'Jadhav Farm Machinery (sample)', phoneNumber: '0000000000', serviceArea: 'Narayangaon, Alephata, Belhe', description: 'Sample provider for demonstration', approvalStatus: 'approved', createdAt: t - 80 * DAY, isDemo: true },
    { uid: 'demo-provider-pending1', displayName: 'Sample Owner – Shinde', email: 'pending1@nammaaroura.demo', role: 'provider', village: 'Rajuri', businessName: 'Shinde Tractors (sample)', phoneNumber: '0000000000', serviceArea: 'Rajuri, Belhe', description: 'Awaiting approval (sample)', approvalStatus: 'pending', createdAt: t - 2 * DAY, isDemo: true },
    { uid: 'demo-provider-pending2', displayName: 'Sample Owner – More', email: 'pending2@nammaaroura.demo', role: 'provider', village: 'Otur', businessName: 'More Sprayer Seva (sample)', phoneNumber: '0000000000', serviceArea: 'Otur, Dhamani', description: 'Awaiting approval (sample)', approvalStatus: 'pending', createdAt: t - 1 * DAY, isDemo: true },
    { uid: DEMO_ADMIN.uid, displayName: 'Sample FPO Admin', email: DEMO_ADMIN.email, role: 'admin', village: 'Junnar', businessName: 'Junnar FPO (sample)', phoneNumber: '', serviceArea: '', description: '', approvalStatus: 'approved', createdAt: t - 120 * DAY, isDemo: true },
  ]
  const profiles: UserProfile[] = baseProfiles.map((p) => ({ ...p, place: p.role === 'admin' ? placeFor(p.village) : placeFor(p.village), serviceAreas: p.serviceArea ? areasFromNames(p.serviceArea.split(',').map((x) => x.trim()).filter(Boolean)) : [] }))

  const eq = (id: string, ownerUid: string, ownerName: string, o: Partial<Equipment>): Equipment => ({
    id, ownerUid, ownerName, ownerApproved: true, machineryType: 'tractor', model: '', description: 'Sample listing', village: 'Junnar', serviceVillages: [], place: null, serviceAreas: [],
    rateAmount: 0, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null, createdAt: t - 60 * DAY, updatedAt: t - 10 * DAY, isDemo: true, ...o,
  })
  const P1 = 'Patil Agro Services (sample)'
  const P2 = 'Jadhav Farm Machinery (sample)'
  const equipment: Equipment[] = [
    eq('demo-eq-1', DEMO_PROVIDER.uid, P1, { machineryType: 'tractor', model: '45 HP tractor', village: 'Junnar', serviceVillages: ['Junnar', 'Otur', 'Ozar'], rateAmount: 900, rateUnit: 'acre' }),
    eq('demo-eq-2', DEMO_PROVIDER.uid, P1, { machineryType: 'rotavator', model: '6-ft rotavator', village: 'Junnar', serviceVillages: ['Junnar', 'Otur'], rateAmount: 1200, rateUnit: 'acre' }),
    eq('demo-eq-3', DEMO_PROVIDER.uid, P1, { machineryType: 'plough', model: '3-bottom plough', village: 'Junnar', serviceVillages: ['Junnar', 'Ozar'], rateAmount: 700, rateUnit: 'acre', availabilityStatus: 'unavailable' }),
    eq('demo-eq-4', DEMO_PROVIDER2.uid, P2, { machineryType: 'harvester', model: 'Combine harvester', village: 'Narayangaon', serviceVillages: ['Narayangaon', 'Alephata', 'Belhe'], rateAmount: 2200, rateUnit: 'acre' }),
    eq('demo-eq-5', DEMO_PROVIDER2.uid, P2, { machineryType: 'sprayer', model: 'Tractor-mounted boom sprayer', village: 'Narayangaon', serviceVillages: ['Narayangaon', 'Alephata', 'Ale'], rateAmount: 350, rateUnit: 'acre' }),
    eq('demo-eq-6', DEMO_PROVIDER2.uid, P2, { machineryType: 'seed_drill', model: '9-row seed drill', village: 'Alephata', serviceVillages: ['Alephata', 'Belhe', 'Ale'], rateAmount: 600, rateUnit: 'acre' }),
    eq('demo-eq-7', DEMO_PROVIDER2.uid, P2, { machineryType: 'tractor', model: '50 HP tractor', village: 'Narayangaon', serviceVillages: ['Narayangaon', 'Alephata'], rateAmount: 150, rateUnit: 'hour' }),
    eq('demo-eq-8', DEMO_PROVIDER.uid, P1, { machineryType: 'water_tanker', model: '5000 L tanker', village: 'Otur', serviceVillages: ['Otur', 'Junnar'], rateAmount: 800, rateUnit: 'trip' }),
  ]

  // derive LGD places/areas from the sample village names
  equipment.forEach((e) => { e.place = placeFor(e.village); e.village = e.place.villageName; e.serviceAreas = areasFromNames(e.serviceVillages) })

  let n = 0
  const rq = (o: Partial<ServiceRequest>): ServiceRequest => {
    n++
    return {
      id: `demo-req-${n}`, farmerUid: `demo-farmer-${n}`, farmerName: null, source: 'manual_web', language: 'mr-IN', village: 'Junnar', villageMatched: true, place: null,
      landmark: null, location: null, machineryType: 'tractor', operation: 'ploughing', landArea: 2, landUnit: 'acre', requiredDate: d(3), dateNote: null,
      urgency: 'normal', budgetAmount: null, budgetCurrency: 'INR', notes: null, status: 'open', assignedProviderUid: null, assignedProviderName: null,
      providerQuoteAmount: null, providerQuoteMessage: null, declinedProviderUids: [], consentGiven: true, createdAt: t - n * 3600_000, updatedAt: t - n * 3600_000, isDemo: true, ...o,
    }
  }
  const requests: ServiceRequest[] = [
    // community demand group: 3 tractor-ploughing requests in Junnar / Otur
    rq({ farmerName: 'Sample Farmer A', village: 'Junnar', requiredDate: d(2), landArea: 2, source: 'browser_voice' }),
    rq({ farmerName: 'Sample Farmer B', village: 'Junnar', requiredDate: d(3), landArea: 1.5 }),
    rq({ farmerName: 'Sample Farmer C', village: 'Otur', requiredDate: d(3), landArea: 3, source: 'browser_voice' }),
    // urgent / emergency
    rq({ farmerName: 'Sample Farmer D', village: 'Narayangaon', machineryType: 'sprayer', operation: 'spraying', requiredDate: d(0), urgency: 'emergency', landArea: 4, budgetAmount: 1500 }),
    rq({ village: 'Alephata', machineryType: 'harvester', operation: 'harvesting', requiredDate: d(5), urgency: 'high', landArea: 5 }),
    rq({ village: 'Belhe', machineryType: 'seed_drill', operation: 'sowing', requiredDate: d(6), landArea: 2.5 }),
    rq({ village: 'Rajuri', machineryType: 'rotavator', operation: 'land_preparation', requiredDate: d(4), landArea: 1, landUnit: 'hectare' }),
    rq({ village: 'Ozar', machineryType: 'tractor', operation: 'transportation', requiredDate: d(7), landArea: 1 }),
    // in-flight
    rq({ village: 'Junnar', machineryType: 'rotavator', operation: 'land_preparation', status: 'quoted', assignedProviderUid: DEMO_PROVIDER.uid, assignedProviderName: 'Patil Agro Services (sample)', providerQuoteAmount: 2400, providerQuoteMessage: 'Can come on the requested date.', requiredDate: d(2) }),
    rq({ village: 'Narayangaon', machineryType: 'harvester', operation: 'harvesting', status: 'accepted', assignedProviderUid: DEMO_PROVIDER2.uid, assignedProviderName: 'Jadhav Farm Machinery (sample)', providerQuoteAmount: 11000, requiredDate: d(4), landArea: 5 }),
    rq({ village: 'Alephata', machineryType: 'sprayer', operation: 'spraying', status: 'in_progress', assignedProviderUid: DEMO_PROVIDER2.uid, assignedProviderName: 'Jadhav Farm Machinery (sample)', providerQuoteAmount: 1400, requiredDate: d(0), landArea: 4 }),
    // completed in previous months (for the monthly chart) – sample only
    rq({ village: 'Junnar', status: 'completed', assignedProviderUid: DEMO_PROVIDER.uid, assignedProviderName: 'Patil Agro Services (sample)', providerQuoteAmount: 1800, requiredDate: d(-40), createdAt: t - 47 * DAY, updatedAt: t - 40 * DAY }),
    rq({ village: 'Otur', status: 'completed', assignedProviderUid: DEMO_PROVIDER.uid, assignedProviderName: 'Patil Agro Services (sample)', providerQuoteAmount: 2700, requiredDate: d(-35), createdAt: t - 41 * DAY, updatedAt: t - 35 * DAY, landArea: 3 }),
    rq({ village: 'Narayangaon', machineryType: 'harvester', operation: 'harvesting', status: 'completed', assignedProviderUid: DEMO_PROVIDER2.uid, assignedProviderName: 'Jadhav Farm Machinery (sample)', providerQuoteAmount: 9000, requiredDate: d(-70), createdAt: t - 78 * DAY, updatedAt: t - 70 * DAY }),
    rq({ village: 'Belhe', machineryType: 'seed_drill', operation: 'sowing', status: 'completed', assignedProviderUid: DEMO_PROVIDER2.uid, assignedProviderName: 'Jadhav Farm Machinery (sample)', providerQuoteAmount: 1500, requiredDate: d(-100), createdAt: t - 108 * DAY, updatedAt: t - 100 * DAY }),
    rq({ village: 'Junnar', status: 'cancelled', createdAt: t - 20 * DAY, updatedAt: t - 19 * DAY, requiredDate: d(-15) }),
  ]

  // India-wide samples (other states) – fictional farmers, real LGD places
  requests.push(
    rq({ farmerName: 'Sample Farmer E', village: 'Agasanahalli', language: 'kn-IN', machineryType: 'tractor', operation: 'ploughing', requiredDate: d(3), landArea: 3 }),
    rq({ farmerName: 'Sample Farmer F', village: 'Arshanpalle', language: 'te-IN', machineryType: 'harvester', operation: 'harvesting', requiredDate: d(6), landArea: 6, urgency: 'high' }),
    rq({ village: 'Adambai North', language: 'ta-IN', machineryType: 'sprayer', operation: 'spraying', requiredDate: d(2), landArea: 2 }),
  )
  equipment.push(
    eq('demo-eq-9', DEMO_PROVIDER2.uid, P2, { machineryType: 'tractor', model: '55 HP tractor (Dharwad sample)', village: 'Agasanahalli', serviceVillages: ['Agasanahalli'], rateAmount: 800, rateUnit: 'acre' }),
  )
  equipment[equipment.length - 1].place = placeFor('Agasanahalli')
  equipment[equipment.length - 1].serviceAreas = [{ level: 'subDistrict', stateCode: 29, stateName: 'Karnataka', districtCode: 536, districtName: 'Dharwad', subDistrictCode: 5473, subDistrictName: 'Dharwad', villageCode: null, villageName: null }]
  // an unlisted village awaiting admin review (Dhamani is in a different sub-district in LGD)
  requests.push(rq({ farmerName: 'Sample Farmer G', village: 'Dhamani', machineryType: 'tractor', operation: 'ploughing', requiredDate: d(5), landArea: 2 }))
  requests.forEach((r) => { r.place = placeFor(r.village); r.village = r.place.villageName; r.villageMatched = r.place.villageListed; r.placeReview = r.place.villageListed ? null : 'pending' })

  const done = requests.filter((r) => r.status === 'completed')
  const feedback: Feedback[] = done.slice(0, 3).map((r, i) => ({
    id: r.id, requestId: r.id, farmerUid: r.farmerUid, providerUid: r.assignedProviderUid!, rating: [5, 4, 5][i], comment: ['Sample feedback: on time.', 'Sample feedback: good work.', null][i], createdAt: r.updatedAt + DAY, 
  }))
  return { profiles, equipment, requests, feedback }
}
