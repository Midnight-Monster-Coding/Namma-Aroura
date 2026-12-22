/**
 * Firestore security-rules tests (Firebase Emulator).
 *
 * Run:   cd rules-tests && npm install && npm test        (needs JDK 25+ for current firebase-tools, and network access to download the emulator)
 *
 * STATUS: written but NOT executed in the development sandbox that produced this upgrade (no JDK 25, emulator jar host blocked).
 * Run it before deploying the rules. The static checks in src/test/rules.static.test.ts DO run in `npm run test`.
 */
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } from 'firebase/firestore'

const ADMIN = 'adminuid1234567890123456789012'
let env
beforeAll(async () => {
  const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8').replace('REPLACE_WITH_ADMIN_UID', ADMIN)
  env = await initializeTestEnvironment({ projectId: 'demo-namma-aroura', firestore: { rules } })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearFirestore())

const junnar = { stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar', villageCode: 944054, villageName: 'Junnar', villageNameLocal: 'जुन्नर', villageListed: true }
const request = (uid, over = {}) => ({
  farmerUid: uid, farmerName: null, source: 'manual_web', language: 'mr-IN', place: junnar, placeReview: null, village: 'Junnar', villageMatched: true, landmark: null, location: null,
  machineryType: 'tractor', operation: 'ploughing', landArea: 2, landUnit: 'acre', requiredDate: '2026-12-30', dateNote: null, urgency: 'normal', budgetAmount: null, budgetCurrency: 'INR', notes: null,
  status: 'open', assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null, declinedProviderUids: [], consentGiven: true,
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over,
})

describe('requests', () => {
  it('a farmer can create a request with a valid LGD place', async () => {
    const db = env.authenticatedContext('farmer1').firestore()
    await assertSucceeds(setDoc(doc(db, 'serviceRequests', 'r1'), request('farmer1')))
  })
  it('accepts every Eighth Schedule language id', async () => {
    const db = env.authenticatedContext('farmer1').firestore()
    await assertSucceeds(setDoc(doc(db, 'serviceRequests', 'r-ta'), request('farmer1', { language: 'ta-IN' })))
    await assertSucceeds(setDoc(doc(db, 'serviceRequests', 'r-sat'), request('farmer1', { language: 'sat-IN' })))
  })
  it('rejects an unknown language, a missing place, a malformed place, and a name/place mismatch', async () => {
    const db = env.authenticatedContext('farmer1').firestore()
    await assertFails(setDoc(doc(db, 'serviceRequests', 'a'), request('farmer1', { language: 'xx-YY' })))
    const { place: _p, ...noPlace } = request('farmer1')
    await assertFails(setDoc(doc(db, 'serviceRequests', 'b'), noPlace))
    await assertFails(setDoc(doc(db, 'serviceRequests', 'c'), request('farmer1', { place: { ...junnar, districtCode: 'x' } })))
    await assertFails(setDoc(doc(db, 'serviceRequests', 'd'), request('farmer1', { village: 'Otur' })))
  })
  it('an unlisted village must have villageCode null and be queued for review', async () => {
    const db = env.authenticatedContext('farmer1').firestore()
    const unlisted = { ...junnar, villageCode: null, villageListed: false, villageName: 'Newwadi', villageNameLocal: null }
    await assertSucceeds(setDoc(doc(db, 'serviceRequests', 'u1'), request('farmer1', { place: unlisted, village: 'Newwadi', villageMatched: false, placeReview: 'pending' })))
    await assertFails(setDoc(doc(db, 'serviceRequests', 'u2'), request('farmer1', { place: unlisted, village: 'Newwadi', villageMatched: false, placeReview: null })))
    await assertFails(setDoc(doc(db, 'serviceRequests', 'u3'), request('farmer1', { place: { ...unlisted, villageCode: 5 }, village: 'Newwadi', villageMatched: false, placeReview: 'pending' })))
  })
  it("farmers cannot read or create other farmers' requests", async () => {
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'serviceRequests', 'r9'), request('farmer2', { createdAt: Timestamp.now(), updatedAt: Timestamp.now() })))
    const db = env.authenticatedContext('farmer1').firestore()
    await assertFails(getDoc(doc(db, 'serviceRequests', 'r9')))
    await assertFails(setDoc(doc(db, 'serviceRequests', 'r10'), request('farmer2')))
  })
  it('only the admin can mark an unlisted village as reviewed', async () => {
    const unlisted = { ...junnar, villageCode: null, villageListed: false, villageName: 'Newwadi', villageNameLocal: null }
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'serviceRequests', 'u1'), request('farmer1', { place: unlisted, village: 'Newwadi', villageMatched: false, placeReview: 'pending', createdAt: Timestamp.now(), updatedAt: Timestamp.now() })))
    await assertFails(updateDoc(doc(env.authenticatedContext('farmer1').firestore(), 'serviceRequests', 'u1'), { placeReview: 'resolved', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(env.authenticatedContext(ADMIN).firestore(), 'serviceRequests', 'u1'), { placeReview: 'resolved', updatedAt: serverTimestamp() }))
  })
})

describe('providers and equipment', () => {
  const equipment = (uid, over = {}) => ({ ownerUid: uid, ownerName: 'P', ownerApproved: true, machineryType: 'tractor', model: 'T', description: '', village: 'Junnar', place: junnar, serviceVillages: [], serviceAreas: [{ level: 'district', stateCode: 27, districtCode: 490 }], rateAmount: 800, rateUnit: 'acre', availabilityStatus: 'available', availableFrom: null, availableUntil: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...over })
  it('an UNAPPROVED provider cannot list machinery', async () => {
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'users', 'prov1'), { uid: 'prov1', role: 'provider', approvalStatus: 'pending', displayName: 'P', email: 'p@x.in', village: 'Junnar', businessName: 'B', phoneNumber: '1234567890', serviceArea: '', description: '', createdAt: Timestamp.now() }))
    await assertFails(setDoc(doc(env.authenticatedContext('prov1').firestore(), 'equipment', 'e1'), equipment('prov1')))
  })
  it('a user cannot approve themselves', async () => {
    await env.withSecurityRulesDisabled(async (c) => setDoc(doc(c.firestore(), 'users', 'prov1'), { uid: 'prov1', role: 'provider', approvalStatus: 'pending', displayName: 'P', email: 'p@x.in', village: 'Junnar', businessName: 'B', phoneNumber: '1234567890', serviceArea: '', description: '', createdAt: Timestamp.now() }))
    await assertFails(updateDoc(doc(env.authenticatedContext('prov1').firestore(), 'users', 'prov1'), { approvalStatus: 'approved' }))
  })
  it('there is no catch-all: unknown collections are closed', async () => {
    await assertFails(setDoc(doc(env.authenticatedContext('farmer1').firestore(), 'anything', 'x'), { a: 1 }))
  })
})
