import type { Feedback, NewRequestInput, RequestStatus, ServiceRequest } from '../../types/request'
import type { Equipment, EquipmentInput, AvailabilityStatus } from '../../types/equipment'
import type { ApprovalStatus, UserProfile } from '../../types/provider'

export type Unsub = () => void
export type RequestScope = { role: 'farmer'; uid: string } | { role: 'provider'; uid: string } | { role: 'admin' }
export type EquipmentScope = { role: 'owner'; uid: string } | { role: 'all' } | { role: 'admin' }
export type FeedbackScope = { role: 'farmer' | 'provider'; uid: string } | { role: 'admin' }
export type ErrCb = (e: Error) => void

export class StoreError extends Error {
  constructor(public code: 'conflict' | 'permission' | 'not_found' | 'invalid' | 'network' | 'unknown', message: string) {
    super(message)
  }
}

/** One interface, two implementations (local demo / Firebase). UI never touches Firestore directly. */
export interface DataStore {
  readonly mode: 'demo' | 'firebase'

  subscribeRequests(scope: RequestScope, cb: (r: ServiceRequest[]) => void, onError?: ErrCb): Unsub
  /** Resolves only after the write is confirmed. `requestId` makes retries idempotent (no duplicates). */
  createRequest(input: NewRequestInput, farmerUid: string, requestId?: string): Promise<ServiceRequest>
  cancelRequest(requestId: string, actor: { uid: string; role: 'farmer' | 'admin' }): Promise<void>
  /** Transactional "accept + quote". Throws StoreError('conflict') if another provider got there first. */
  submitQuote(requestId: string, provider: { uid: string; name: string }, amount: number, message: string | null): Promise<void>
  declineRequest(requestId: string, providerUid: string): Promise<void>
  /** Admin only: mark an unlisted-village request as reviewed (resolved) or dismissed. */
  reviewPlace(requestId: string, status: 'resolved' | 'dismissed'): Promise<void>
  respondToQuote(requestId: string, farmerUid: string, accept: boolean): Promise<void>
  updateServiceStatus(requestId: string, providerUid: string, status: Extract<RequestStatus, 'scheduled' | 'in_progress' | 'completed'>): Promise<void>

  subscribeEquipment(scope: EquipmentScope, cb: (e: Equipment[]) => void, onError?: ErrCb): Unsub
  saveEquipment(owner: { uid: string; name: string }, input: EquipmentInput, id?: string): Promise<void>
  deleteEquipment(id: string, ownerUid: string): Promise<void>
  setEquipmentAvailability(id: string, ownerUid: string, status: AvailabilityStatus): Promise<void>

  subscribeProfile(uid: string, cb: (p: UserProfile | null) => void, onError?: ErrCb): Unsub
  subscribeProfiles(cb: (p: UserProfile[]) => void, onError?: ErrCb): Unsub // admin only
  setApproval(uid: string, status: ApprovalStatus): Promise<void> // admin only

  subscribeFeedback(scope: FeedbackScope, cb: (f: Feedback[]) => void, onError?: ErrCb): Unsub
  submitFeedback(fb: Omit<Feedback, 'id' | 'createdAt'>): Promise<void>
}

export type StaffRole = 'provider' | 'admin'
export interface StaffUser { uid: string; email: string; role: StaffRole }

export interface AuthService {
  readonly mode: 'demo' | 'firebase'
  /** Anonymous (Firebase) or local (demo) farmer id – created on demand, no sign-up form. */
  getFarmerUid(): Promise<string>
  onStaffChange(cb: (u: StaffUser | null) => void): Unsub
  login(email: string, password: string): Promise<void>
  registerProvider(input: import('../../types/provider').ProviderRegistrationInput): Promise<void>
  logout(): Promise<void>
}
