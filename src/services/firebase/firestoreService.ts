import {
  addDoc, arrayUnion, collection, deleteDoc, doc, getDocs, onSnapshot, query, runTransaction, serverTimestamp, setDoc,
  Timestamp, updateDoc, where, writeBatch, type DocumentData, type Firestore, type Query,
} from 'firebase/firestore'
import type { Feedback, NewRequestInput, ServiceRequest } from '../../types/request'
import type { Equipment } from '../../types/equipment'
import type { UserProfile } from '../../types/provider'
import { validateNewRequest, firstValidationMessage } from '../../features/requests/requestValidation'
import { migrateEquipment, migrateProfile, migrateRequest } from '../../features/location/migration'
import { StoreError, type DataStore, type ErrCb } from '../repositories/types'
import { firebase } from './firebaseConfig'

const ms = (v: unknown): number => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now())

function mapError(e: unknown): StoreError {
  if (e instanceof StoreError) return e
  const code = (e as { code?: string })?.code ?? ''
  const msg = (e as Error)?.message ?? 'Unknown error'
  if (code.includes('permission-denied')) return new StoreError('permission', 'Permission denied by security rules')
  if (code.includes('unavailable') || code.includes('deadline')) return new StoreError('network', 'Network problem – please check your internet connection')
  if (code.includes('not-found')) return new StoreError('not_found', 'Record not found')
  return new StoreError('unknown', msg)
}
async function wrap<T>(p: Promise<T>): Promise<T> {
  try { return await p } catch (e) { throw mapError(e) }
}
const withTimeout = <T,>(p: Promise<T>, msg: string, t = 15000): Promise<T> =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new StoreError('network', msg)), t))])

// Old documents (no `place`, or the retired 'reviewing' status) are normalised on read; nothing is rewritten in Firestore.
const toRequest = (id: string, d: DocumentData): ServiceRequest => migrateRequest({ ...(d as ServiceRequest), id, createdAt: ms(d.createdAt), updatedAt: ms(d.updatedAt), declinedProviderUids: d.declinedProviderUids ?? [] })
const toEquipment = (id: string, d: DocumentData): Equipment => migrateEquipment({ ...(d as Equipment), id, createdAt: ms(d.createdAt), updatedAt: ms(d.updatedAt) })
const toProfile = (id: string, d: DocumentData): UserProfile => migrateProfile({ ...(d as UserProfile), uid: id, createdAt: ms(d.createdAt) })
const toFeedback = (id: string, d: DocumentData): Feedback => ({ ...(d as Feedback), id, createdAt: ms(d.createdAt) })

function listen<T>(q: Query, map: (id: string, d: DocumentData) => T, cb: (v: T[]) => void, onError?: ErrCb) {
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => map(d.id, d.data({ serverTimestamps: 'estimate' })))), (e) => onError?.(mapError(e)))
}

export function createFirestoreStore(): DataStore {
  const { farmerDb, staffDb } = firebase()
  const col = (db: Firestore, n: string) => collection(db, n)

  return {
    mode: 'firebase',

    subscribeRequests(scope, cb, onError) {
      if (scope.role === 'farmer') return listen(query(col(farmerDb, 'serviceRequests'), where('farmerUid', '==', scope.uid)), toRequest, cb, onError)
      if (scope.role === 'admin') return listen(query(col(staffDb, 'serviceRequests')), toRequest, cb, onError)
      // provider: two rule-compatible queries merged on the client
      let open: ServiceRequest[] = []
      let mine: ServiceRequest[] = []
      const push = () => { const m = new Map<string, ServiceRequest>(); [...open, ...mine].forEach((r) => m.set(r.id, r)); cb([...m.values()]) }
      // 'reviewing' is retired but may still exist on old documents, so the query keeps accepting it
      const u1 = listen(query(col(staffDb, 'serviceRequests'), where('status', 'in', ['open', 'reviewing'])), toRequest, (v) => { open = v; push() }, onError)
      const u2 = listen(query(col(staffDb, 'serviceRequests'), where('assignedProviderUid', '==', scope.uid)), toRequest, (v) => { mine = v; push() }, onError)
      return () => { u1(); u2() }
    },

    async createRequest(input: NewRequestInput, farmerUid, requestId) {
      const errs = validateNewRequest(input)
      if (Object.keys(errs).length) throw new StoreError('invalid', firstValidationMessage(errs) ?? 'Invalid request')
      // Deterministic id => a retry after a timeout can never create a duplicate document.
      const ref = requestId ? doc(col(farmerDb, 'serviceRequests'), requestId) : doc(col(farmerDb, 'serviceRequests'))
      const data = {
        farmerUid, farmerName: input.farmerName ?? null, source: input.source, language: input.language,
        place: input.place, village: input.place.villageName.trim(), villageMatched: input.place.villageListed, placeReview: input.place.villageListed ? null : 'pending', landmark: input.landmark ?? null, location: null,
        machineryType: input.machineryType, operation: input.operation, landArea: input.landArea, landUnit: input.landUnit,
        requiredDate: input.requiredDate, dateNote: input.dateNote ?? null, urgency: input.urgency,
        budgetAmount: input.budgetAmount ?? null, budgetCurrency: 'INR', notes: input.notes ?? null,
        status: 'open', assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null,
        declinedProviderUids: [], consentGiven: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      }
      // setDoc resolves only after the backend has acknowledged the write.
      await wrap(withTimeout(setDoc(ref, data), 'Could not confirm that your request was saved. Check your internet and press Submit again – it will not be duplicated.'))
      return toRequest(ref.id, { ...data, createdAt: Date.now(), updatedAt: Date.now() })
    },

    async cancelRequest(id, actor) {
      const db = actor.role === 'admin' ? staffDb : farmerDb
      await wrap(updateDoc(doc(db, 'serviceRequests', id), { status: 'cancelled', updatedAt: serverTimestamp() }))
    },

    async reviewPlace(id, status) {
      await wrap(updateDoc(doc(staffDb, 'serviceRequests', id), { placeReview: status, updatedAt: serverTimestamp() }))
    },

    async submitQuote(id, provider, amount, message) {
      const ref = doc(staffDb, 'serviceRequests', id)
      await wrap(runTransaction(staffDb, async (tx) => {
        const snap = await tx.get(ref)
        if (!snap.exists()) throw new StoreError('not_found', 'Request not found')
        const r = snap.data()
        if (!['open', 'reviewing'].includes(r.status) || r.assignedProviderUid) throw new StoreError('conflict', 'Another provider has already responded to this request')
        if ((r.declinedProviderUids ?? []).includes(provider.uid)) throw new StoreError('conflict', 'You declined this request')
        tx.update(ref, { status: 'quoted', assignedProviderUid: provider.uid, assignedProviderName: provider.name, providerQuoteAmount: amount, providerQuoteMessage: message?.trim() || null, updatedAt: serverTimestamp() })
      }))
    },

    async declineRequest(id, providerUid) {
      await wrap(updateDoc(doc(staffDb, 'serviceRequests', id), { declinedProviderUids: arrayUnion(providerUid), updatedAt: serverTimestamp() }))
    },

    async respondToQuote(id, farmerUid, accept) {
      const ref = doc(farmerDb, 'serviceRequests', id)
      await wrap(runTransaction(farmerDb, async (tx) => {
        const snap = await tx.get(ref)
        const r = snap.data()
        if (!r || r.farmerUid !== farmerUid) throw new StoreError('permission', 'Not your request')
        if (r.status !== 'quoted') throw new StoreError('conflict', 'There is no quotation to respond to')
        if (accept) tx.update(ref, { status: 'accepted', updatedAt: serverTimestamp() })
        else tx.update(ref, { status: 'open', assignedProviderUid: null, assignedProviderName: null, providerQuoteAmount: null, providerQuoteMessage: null, declinedProviderUids: [...(r.declinedProviderUids ?? []), r.assignedProviderUid], updatedAt: serverTimestamp() })
      }))
    },

    async updateServiceStatus(id, providerUid, status) {
      const ref = doc(staffDb, 'serviceRequests', id)
      await wrap(runTransaction(staffDb, async (tx) => {
        const r = (await tx.get(ref)).data()
        if (!r || r.assignedProviderUid !== providerUid) throw new StoreError('permission', 'This job is not assigned to you')
        const ok: Record<string, string[]> = { accepted: ['scheduled', 'in_progress'], scheduled: ['in_progress'], in_progress: ['completed'] }
        if (!ok[r.status]?.includes(status)) throw new StoreError('conflict', `Cannot move from ${r.status} to ${status}`)
        tx.update(ref, { status, updatedAt: serverTimestamp() })
      }))
    },

    subscribeEquipment(scope, cb, onError) {
      // farmers (anonymous) read through the farmer app; owners through the staff app
      if (scope.role === 'owner') return listen(query(col(staffDb, 'equipment'), where('ownerUid', '==', scope.uid)), toEquipment, cb, onError)
      if (scope.role === 'admin') return listen(query(col(staffDb, 'equipment')), toEquipment, cb, onError)
      return listen(query(col(farmerDb, 'equipment'), where('ownerApproved', '==', true)), toEquipment, cb, onError)
    },
    async saveEquipment(owner, input, id) {
      if (!input.place || !input.serviceAreas?.length) throw new StoreError('invalid', 'Choose where the machinery is based and at least one service area')
      // old readers still use the name fields, so they are kept in sync with the LGD place/areas
      input = { ...input, village: input.place.villageName, serviceVillages: input.serviceAreas.filter((a) => a.level === 'village' && a.villageName).map((a) => a.villageName as string) }
      const base = { ...input, ownerUid: owner.uid, ownerName: owner.name, ownerApproved: true, updatedAt: serverTimestamp() }
      if (id) await wrap(updateDoc(doc(staffDb, 'equipment', id), { ...input, ownerName: owner.name, updatedAt: serverTimestamp() }))
      else await wrap(addDoc(col(staffDb, 'equipment'), { ...base, createdAt: serverTimestamp() }))
    },
    async deleteEquipment(id) { await wrap(deleteDoc(doc(staffDb, 'equipment', id))) },
    async setEquipmentAvailability(id, _uid, status) { await wrap(updateDoc(doc(staffDb, 'equipment', id), { availabilityStatus: status, updatedAt: serverTimestamp() })) },

    subscribeProfile(uid, cb, onError) {
      return onSnapshot(doc(staffDb, 'users', uid), (s) => cb(s.exists() ? toProfile(s.id, s.data()) : null), (e) => onError?.(mapError(e)))
    },
    subscribeProfiles(cb, onError) { return listen(query(col(staffDb, 'users'), where('role', '==', 'provider')), toProfile, cb, onError) },
    async setApproval(uid, status) {
      await wrap((async () => {
        const batch = writeBatch(staffDb)
        batch.update(doc(staffDb, 'users', uid), { approvalStatus: status, updatedAt: serverTimestamp() })
        // keep the denormalised flag on listings in sync so farmers stop seeing suspended providers' machines
        const eqs = await getDocs(query(col(staffDb, 'equipment'), where('ownerUid', '==', uid)))
        eqs.forEach((d) => batch.update(d.ref, { ownerApproved: status === 'approved', updatedAt: serverTimestamp() }))
        await batch.commit()
      })())
    },

    subscribeFeedback(scope, cb, onError) {
      if (scope.role === 'admin') return listen(query(col(staffDb, 'feedback')), toFeedback, cb, onError)
      if (scope.role === 'provider') return listen(query(col(staffDb, 'feedback'), where('providerUid', '==', scope.uid)), toFeedback, cb, onError)
      return listen(query(col(farmerDb, 'feedback'), where('farmerUid', '==', scope.uid)), toFeedback, cb, onError)
    },
    async submitFeedback(fb) {
      // doc id == requestId => at most one rating per request (rules forbid updates)
      await wrap(setDoc(doc(farmerDb, 'feedback', fb.requestId), { requestId: fb.requestId, farmerUid: fb.farmerUid, providerUid: fb.providerUid, rating: fb.rating, comment: fb.comment ?? null, createdAt: serverTimestamp() }))
    },
  }
}
