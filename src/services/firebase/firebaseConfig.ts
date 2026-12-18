import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'
import { FIREBASE_CONFIG } from '../config'

/**
 * Two Firebase app instances share one project:
 *  - "farmer" (default): anonymous auth – farmers never sign up
 *  - "staff": email/password auth for providers and admins
 * Separate instances keep separate auth sessions, so signing in as a provider in the same browser
 * does not discard the farmer's anonymous identity (and their request history).
 */
const cfg = FIREBASE_CONFIG as Record<string, string>

function app(name: string): FirebaseApp {
  return getApps().some((a) => a.name === name) ? getApp(name) : initializeApp(cfg, name)
}

let cache: { farmerAuth: Auth; staffAuth: Auth; farmerDb: Firestore; staffDb: Firestore } | null = null
export function firebase() {
  if (!cache) {
    const farmerApp = app('farmer')
    const staffApp = app('staff')
    cache = { farmerAuth: getAuth(farmerApp), staffAuth: getAuth(staffApp), farmerDb: getFirestore(farmerApp), staffDb: getFirestore(staffApp) }
  }
  return cache
}
