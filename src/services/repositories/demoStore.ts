/**
 * DEMO MODE backend: all data lives in the browser's localStorage. No network, no Firebase.
 * Seeded sample records carry isDemo=true; anything created by the user does not.
 * Business rules mirror firestore.rules so demo behaviour == Firebase behaviour.
 */
import type { Feedback, NewRequestInput, RequestStatus, ServiceRequest } from '../../types/request'
import type { Equipment, EquipmentInput } from '../../types/equipment'
import type { ApprovalStatus, ProviderRegistrationInput, UserProfile } from '../../types/provider'
import { buildDemoSeed, DEMO_ADMIN, DEMO_PROVIDER, DEMO_PROVIDER2 } from '../../data/demoData'
import { validateNewRequest, firstValidationMessage } from '../../features/requests/requestValidation'
import { migrateEquipment, migrateProfile, migrateRequest } from '../../features/location/migration'
import { StoreError, type AuthService, type DataStore, type StaffUser, type Unsub } from './types'

const KEY = 'namma-aroura-demo-v1'
const FARMER_KEY = 'namma-aroura-demo-farmer'
const STAFF_KEY = 'namma-aroura-demo-staff'

interface Credential { uid: string; email: string; password: string }
interface DemoState {
  requests: ServiceRequest[]
  equipment: Equipment[]
  profiles: UserProfile[]
  feedback: Feedback[]
  credentials: Credential[]
}

export function memoryStorage(): Storage {
  const m = new Map<string, string>()
  return {
    get length() { return m.size },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  }
}

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`

export function createDemoBackend(storage: Storage = (typeof localStorage !== 'undefined' ? localStorage : memoryStorage()), now: () => Date = () => new Date()) {
  let state: DemoState
  const listeners = new Set<() => void>()

  const seed = (): DemoState => {
    const s = buildDemoSeed(now())
    return { ...s, credentials: [DEMO_PROVIDER, DEMO_PROVIDER2, DEMO_ADMIN, { uid: 'demo-provider-pending1', email: 'pending1@nammaaroura.demo', password: 'demo1234' }, { uid: 'demo-provider-pending2', email: 'pending2@nammaaroura.demo', password: 'demo1234' }] }
  }
  const load = (): DemoState => {
    try {
      const raw = storage.getItem(KEY)
      if (raw) {
        // older browsers hold pre-LGD data: migrate it in place (nothing is dropped)
        const old = JSON.parse(raw) as DemoState
        return { ...old, requests: old.requests.map(migrateRequest), equipment: old.equipment.map(migrateEquipment), profiles: old.profiles.map(migrateProfile) }
      }
    } catch { /* corrupted storage -> reseed */ }
    const s = seed()
    try { storage.setItem(KEY, JSON.stringify(s)) } catch { /* storage unavailable: stay in memory */ }
    return s
  }
  state = load()
  const emit = () => listeners.forEach((l) => l())
  const save = () => {
    try { storage.setItem(KEY, JSON.stringify(state)) } catch { /* ignore */ }
    emit()
  }
  if (typeof window !== 'undefined' && storage === (typeof localStorage !== 'undefined' ? localStorage : null)) {
    window.addEventListener('storage', (e) => { if (e.key === KEY) { state = load(); emit() } })
  }
  const watch = <T,>(read: () => T, cb: (v: T) => void): Unsub => {
    const run = () => cb(structuredClone(read()))
    listeners.add(run)
    queueMicrotask(run)
    return () => listeners.delete(run)
  }
  const touch = <T extends { updatedAt: number }>(o: T) => { o.updatedAt = now().getTime() }
  const findReq = (id: string) => {
    const r = state.requests.find((x) => x.id === id)
    if (!r) throw new StoreError('not_found', 'Request not found')
    return r
  }

  const store: DataStore = {
    mode: 'demo',
    subscribeRequests(scope, cb) {
      return watch(() => {
        const all = state.requests
        if (scope.role === 'admin') return all
        if (scope.role === 'farmer') return all.filter((r) => r.farmerUid === scope.uid)
        return all.filter((r) => ['open'].includes(r.status) || r.assignedProviderUid === scope.uid)
      }, cb)
    },
    async createRequest(input: NewRequestInput, farmerUid, requestId) {
      const errs = validateNewRequest(input, now())
      if (Object.keys(errs).length) throw new StoreError('invalid', firstValidationMessage(errs) ?? 'Invalid request')
      const existing = requestId ? state.requests.find((r) => r.id === requestId) : undefined
      if (existing) return structuredClone(existing) // idempotent retry
      const t = now().getTime()
      const r: ServiceRequest = {
        ...input, village: input.place.villageName, villageMatched: input.place.villageListed, placeReview: input.place.villageListed ? null : 'pending', landmark: input.landmark ?? null, dateNote: input.dateNote ?? null, notes: input.notes ?? null,
        id: requestId ?? uid('req'), farmerUid, location: null, budgetCurrency: 'INR', status: 'open',
        assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null,
        declinedProviderUids: [], createdAt: t, updatedAt: t,
      }
      state.requests.push(r)
      save()
      return structuredClone(r)
    },
    async cancelRequest(id, actor) {
      const r = findReq(id)
      if (actor.role === 'farmer' && r.farmerUid !== actor.uid) throw new StoreError('permission', 'Not your request')
      if (!['open', 'quoted', 'accepted', 'scheduled'].includes(r.status)) throw new StoreError('conflict', 'This request can no longer be cancelled')
      r.status = 'cancelled'; touch(r); save()
    },
    async submitQuote(id, provider, amount, message) {
      const p = state.profiles.find((x) => x.uid === provider.uid)
      if (!p || p.role !== 'provider' || p.approvalStatus !== 'approved') throw new StoreError('permission', 'Your provider account is not approved')
      if (!(amount > 0) || amount > 5_000_000) throw new StoreError('invalid', 'Enter a valid quotation amount')
      const r = findReq(id)
      // transaction body: check-then-write is atomic here (single-threaded); in Firestore it runs in runTransaction
      if (!['open'].includes(r.status) || r.assignedProviderUid) throw new StoreError('conflict', 'Another provider has already responded to this request')
      if (r.declinedProviderUids.includes(provider.uid)) throw new StoreError('conflict', 'You declined this request')
      r.status = 'quoted'; r.assignedProviderUid = provider.uid; r.assignedProviderName = provider.name
      r.providerQuoteAmount = amount; r.providerQuoteMessage = message?.trim() || null; touch(r); save()
    },
    async declineRequest(id, providerUid) {
      const r = findReq(id)
      if (r.assignedProviderUid) throw new StoreError('conflict', 'Request already has a provider')
      if (!r.declinedProviderUids.includes(providerUid)) r.declinedProviderUids.push(providerUid)
      touch(r); save()
    },
    async respondToQuote(id, farmerUid, accept) {
      const r = findReq(id)
      if (r.farmerUid !== farmerUid) throw new StoreError('permission', 'Not your request')
      if (r.status !== 'quoted') throw new StoreError('conflict', 'There is no quotation to respond to')
      if (accept) r.status = 'accepted'
      else {
        if (r.assignedProviderUid) r.declinedProviderUids.push(r.assignedProviderUid)
        r.status = 'open'; r.assignedProviderUid = null; r.assignedProviderName = null; r.providerQuoteAmount = null; r.providerQuoteMessage = null
      }
      touch(r); save()
    },
    async updateServiceStatus(id, providerUid, status) {
      const r = findReq(id)
      if (r.assignedProviderUid !== providerUid) throw new StoreError('permission', 'This job is not assigned to you')
      const ok: Record<string, RequestStatus[]> = { accepted: ['scheduled', 'in_progress'], scheduled: ['in_progress'], in_progress: ['completed'] }
      if (!ok[r.status]?.includes(status)) throw new StoreError('conflict', `Cannot move from ${r.status} to ${status}`)
      r.status = status; touch(r); save()
    },

    async reviewPlace(id, status) {
      const r = findReq(id)
      if (r.placeReview !== 'pending') throw new StoreError('conflict', 'This request has no place waiting for review')
      r.placeReview = status; touch(r); save()
    },

    subscribeEquipment(scope, cb) {
      return watch(() => (scope.role === 'owner' ? state.equipment.filter((e) => e.ownerUid === scope.uid) : scope.role === 'admin' ? state.equipment : state.equipment.filter((e) => e.ownerApproved)), cb)
    },
    async saveEquipment(owner, input: EquipmentInput, id) {
      const p = state.profiles.find((x) => x.uid === owner.uid)
      if (!p || p.approvalStatus !== 'approved') throw new StoreError('permission', 'Only approved providers can list machinery')
      if (!input.model.trim()) throw new StoreError('invalid', 'Machinery name/model is required')
      if (!input.place) throw new StoreError('invalid', 'Choose where the machinery is based')
      if (!input.serviceAreas?.length) throw new StoreError('invalid', 'Choose at least one service area')
      input = { ...input, village: input.place.villageName, serviceVillages: input.serviceAreas.filter((a) => a.level === 'village' && a.villageName).map((a) => a.villageName as string) }
      if (!(input.rateAmount >= 0)) throw new StoreError('invalid', 'Rate must be zero or more')
      const t = now().getTime()
      if (id) {
        const e = state.equipment.find((x) => x.id === id)
        if (!e || e.ownerUid !== owner.uid) throw new StoreError('permission', 'Not your equipment')
        Object.assign(e, input, { updatedAt: t, ownerName: owner.name })
      } else state.equipment.push({ ...input, id: uid('eq'), ownerUid: owner.uid, ownerName: owner.name, ownerApproved: true, createdAt: t, updatedAt: t })
      save()
    },
    async deleteEquipment(id, ownerUid) {
      const e = state.equipment.find((x) => x.id === id)
      if (!e || e.ownerUid !== ownerUid) throw new StoreError('permission', 'Not your equipment')
      state.equipment = state.equipment.filter((x) => x.id !== id); save()
    },
    async setEquipmentAvailability(id, ownerUid, status) {
      const e = state.equipment.find((x) => x.id === id)
      if (!e || e.ownerUid !== ownerUid) throw new StoreError('permission', 'Not your equipment')
      e.availabilityStatus = status; touch(e); save()
    },

    subscribeProfile: (id, cb) => watch(() => state.profiles.find((p) => p.uid === id) ?? null, cb),
    subscribeProfiles: (cb) => watch(() => state.profiles.filter((p) => p.role === 'provider'), cb),
    async setApproval(id, status: ApprovalStatus) {
      const p = state.profiles.find((x) => x.uid === id)
      if (!p) throw new StoreError('not_found', 'Provider not found')
      p.approvalStatus = status
      state.equipment.filter((e) => e.ownerUid === id).forEach((e) => { e.ownerApproved = status === 'approved' })
      save()
    },

    subscribeFeedback(scope, cb) {
      return watch(() => state.feedback.filter((f) => scope.role === 'admin' || (scope.role === 'farmer' ? f.farmerUid === scope.uid : f.providerUid === scope.uid)), cb)
    },
    async submitFeedback(fb) {
      const r = findReq(fb.requestId)
      if (r.farmerUid !== fb.farmerUid) throw new StoreError('permission', 'Not your request')
      if (r.status !== 'completed' || r.assignedProviderUid !== fb.providerUid) throw new StoreError('conflict', 'Feedback is only possible after completion')
      if (!Number.isInteger(fb.rating) || fb.rating < 1 || fb.rating > 5) throw new StoreError('invalid', 'Rating must be 1–5')
      if (state.feedback.some((f) => f.requestId === fb.requestId)) throw new StoreError('conflict', 'Feedback already submitted')
      state.feedback.push({ ...fb, id: fb.requestId, createdAt: now().getTime() }); save()
    },
  }

  /* ---------------- demo auth (local only – plain-text passwords, never use for real data) ---------------- */
  const staffListeners = new Set<(u: StaffUser | null) => void>()
  const currentStaff = (): StaffUser | null => {
    try {
      const id = storage.getItem(STAFF_KEY)
      const p = id && state.profiles.find((x) => x.uid === id)
      const c = id && state.credentials.find((x) => x.uid === id)
      return p && c ? { uid: p.uid, email: c.email, role: p.role } : null
    } catch { return null }
  }
  const emitStaff = () => { const u = currentStaff(); staffListeners.forEach((l) => l(u)) }
  const auth: AuthService = {
    mode: 'demo',
    async getFarmerUid() {
      let id = storage.getItem(FARMER_KEY)
      if (!id) { id = uid('demo-me'); try { storage.setItem(FARMER_KEY, id) } catch { /* ignore */ } }
      return id
    },
    onStaffChange(cb) {
      staffListeners.add(cb); queueMicrotask(() => cb(currentStaff()))
      return () => staffListeners.delete(cb)
    },
    async login(email, password) {
      const c = state.credentials.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password)
      if (!c) throw new StoreError('permission', 'Wrong email or password')
      storage.setItem(STAFF_KEY, c.uid); emitStaff()
    },
    async registerProvider(input: ProviderRegistrationInput) {
      if (state.credentials.some((x) => x.email.toLowerCase() === input.email.trim().toLowerCase())) throw new StoreError('conflict', 'This email is already registered')
      if (input.password.length < 6) throw new StoreError('invalid', 'Password must be at least 6 characters')
      const id = uid('demo-prov')
      state.credentials.push({ uid: id, email: input.email.trim(), password: input.password })
      state.profiles.push({ uid: id, displayName: input.displayName, email: input.email.trim(), role: 'provider', village: input.place.villageName, place: input.place, serviceAreas: input.serviceAreas, businessName: input.businessName, phoneNumber: input.phoneNumber, serviceArea: input.serviceArea, description: input.description, approvalStatus: 'pending', createdAt: now().getTime() })
      save(); storage.setItem(STAFF_KEY, id); emitStaff()
    },
    async logout() { storage.removeItem(STAFF_KEY); emitStaff() },
  }

  const reset = () => { state = seed(); try { storage.removeItem(STAFF_KEY) } catch { /* ignore */ } save(); emitStaff() }
  return { store, auth, reset }
}
