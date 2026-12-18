const env = import.meta.env

export const FIREBASE_CONFIG = {
  apiKey: env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: env.VITE_FIREBASE_APP_ID as string | undefined,
}

const forceDemo = String(env.VITE_FORCE_DEMO ?? '').toLowerCase() === 'true'
export const IS_FIREBASE_CONFIGURED = !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && FIREBASE_CONFIG.appId)
export const DATA_MODE: 'demo' | 'firebase' = IS_FIREBASE_CONFIGURED && !forceDemo ? 'firebase' : 'demo'
export const IS_DEMO = DATA_MODE === 'demo'
export const ADMIN_UID_HINT = (env.VITE_ADMIN_UID as string | undefined) ?? ''
