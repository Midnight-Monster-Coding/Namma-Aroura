import { DATA_MODE } from '../config'
import { createDemoBackend } from './demoStore'
import { createFirestoreStore } from '../firebase/firestoreService'
import { createFirebaseAuth } from '../firebase/authService'
import type { AuthService, DataStore } from './types'

export * from './types'

interface Backend { store: DataStore; auth: AuthService; resetDemo: (() => void) | null }

function build(): Backend {
  if (DATA_MODE === 'firebase') return { store: createFirestoreStore(), auth: createFirebaseAuth(), resetDemo: null }
  const d = createDemoBackend()
  return { store: d.store, auth: d.auth, resetDemo: d.reset }
}
export const backend: Backend = build()
export const store = backend.store
export const authService = backend.auth
