import { createUserWithEmailAndPassword, onAuthStateChanged, signInAnonymously, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { ADMIN_UID_HINT } from '../config'
import { StoreError, type AuthService, type StaffUser } from '../repositories/types'
import { firebase } from './firebaseConfig'
import type { UserProfile } from '../../types/provider'

function mapAuthError(e: unknown): StoreError {
  const code = (e as { code?: string })?.code ?? ''
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return new StoreError('permission', 'Wrong email or password')
  if (code.includes('email-already-in-use')) return new StoreError('conflict', 'This email is already registered')
  if (code.includes('weak-password')) return new StoreError('invalid', 'Password must be at least 6 characters')
  if (code.includes('operation-not-allowed')) return new StoreError('permission', 'Enable this sign-in method in the Firebase console (see README)')
  if (code.includes('network')) return new StoreError('network', 'Network problem – please check your internet connection')
  if (code.includes('admin-restricted-operation')) return new StoreError('permission', 'Enable Anonymous sign-in in the Firebase console (see README)')
  return new StoreError('unknown', (e as Error)?.message ?? 'Sign-in failed')
}

export function createFirebaseAuth(): AuthService {
  const { farmerAuth, staffAuth, staffDb } = firebase()
  let anon: Promise<string> | null = null
  return {
    mode: 'firebase',
    getFarmerUid() {
      if (farmerAuth.currentUser) return Promise.resolve(farmerAuth.currentUser.uid)
      if (!anon) anon = signInAnonymously(farmerAuth).then((c) => c.user.uid).catch((e) => { anon = null; throw mapAuthError(e) })
      return anon
    },
    onStaffChange(cb) {
      return onAuthStateChanged(staffAuth, (u) => {
        if (!u) return cb(null)
        // Role comes from the users/{uid} document or the admin UID – never from anything the browser sends.
        const role: StaffUser['role'] = ADMIN_UID_HINT && u.uid === ADMIN_UID_HINT ? 'admin' : 'provider'
        cb({ uid: u.uid, email: u.email ?? '', role })
      })
    },
    async login(email, password) {
      try { await signInWithEmailAndPassword(staffAuth, email.trim(), password) } catch (e) { throw mapAuthError(e) }
    },
    async registerProvider(input) {
      let cred
      try { cred = await createUserWithEmailAndPassword(staffAuth, input.email.trim(), input.password) } catch (e) { throw mapAuthError(e) }
      const profile: Omit<UserProfile, 'createdAt'> & { createdAt: unknown } = {
        uid: cred.user.uid, displayName: input.displayName, email: input.email.trim(), role: 'provider', village: input.place.villageName, place: input.place, serviceAreas: input.serviceAreas,
        businessName: input.businessName, phoneNumber: input.phoneNumber, serviceArea: input.serviceArea, description: input.description,
        approvalStatus: 'pending', createdAt: serverTimestamp(),
      }
      try { await setDoc(doc(staffDb, 'users', cred.user.uid), profile) } catch (e) {
        throw new StoreError('permission', 'Account created, but the profile could not be saved. Check Firestore rules (see README).')
      }
    },
    async logout() { await signOut(staffAuth) },
  }
}
