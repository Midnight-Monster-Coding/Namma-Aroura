import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider, ReCaptchaV3Provider } from 'firebase/app-check'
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

const env = import.meta.env
const checked = new Set<string>()
/**
 * App Check is REQUIRED for Firebase AI Logic (enforced in the console) and protects Firestore too.
 * It needs a reCAPTCHA site key (VITE_APPCHECK_SITE_KEY). Without a key nothing is initialised, AI calls are refused by
 * the server, and the app falls back to buttons/typing. Local development uses a debug token (VITE_APPCHECK_DEBUG_TOKEN).
 */
function withAppCheck(a: FirebaseApp): FirebaseApp {
  const key = env.VITE_APPCHECK_SITE_KEY as string | undefined
  if (!key || checked.has(a.name)) return a
  checked.add(a.name)
  try {
    if (env.DEV) (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = (env.VITE_APPCHECK_DEBUG_TOKEN as string | undefined) || true
    const provider = String(env.VITE_APPCHECK_PROVIDER ?? 'enterprise') === 'v3' ? new ReCaptchaV3Provider(key) : new ReCaptchaEnterpriseProvider(key)
    initializeAppCheck(a, { provider, isTokenAutoRefreshEnabled: true })
  } catch (e) { console.warn('App Check could not be initialised', e) }
  return a
}

function app(name: string): FirebaseApp {
  return withAppCheck(getApps().some((a) => a.name === name) ? getApp(name) : initializeApp(cfg, name))
}

/** The anonymous-farmer app instance: Gemini (Firebase AI Logic) is attached to this one. */
export const farmerFirebaseApp = (): FirebaseApp => app('farmer')

let cache: { farmerAuth: Auth; staffAuth: Auth; farmerDb: Firestore; staffDb: Firestore } | null = null
export function firebase() {
  if (!cache) {
    const farmerApp = app('farmer')
    const staffApp = app('staff')
    cache = { farmerAuth: getAuth(farmerApp), staffAuth: getAuth(staffApp), farmerDb: getFirestore(farmerApp), staffDb: getFirestore(staffApp) }
  }
  return cache
}
