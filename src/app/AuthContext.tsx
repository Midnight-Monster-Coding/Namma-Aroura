import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authService, store, type StaffUser } from '../services/repositories'
import type { UserProfile } from '../types/provider'

interface StaffCtx {
  loading: boolean
  user: StaffUser | null
  profile: UserProfile | null
  profileLoading: boolean
  isAdmin: boolean
  isProvider: boolean
  /** approved provider */
  canOperate: boolean
  logout: () => Promise<void>
}
const Ctx = createContext<StaffCtx | null>(null)

export function StaffProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<StaffUser | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [profileLoading, setProfileLoading] = useState(false)

  useEffect(() => authService.onStaffChange((u) => { setUser(u); setLoading(false) }), [])
  useEffect(() => {
    if (!user) { setProfile(null); setProfileLoading(false); return }
    setProfileLoading(true)
    return store.subscribeProfile(user.uid, (p) => { setProfile(p); setProfileLoading(false) }, () => setProfileLoading(false))
  }, [user])

  const logout = useCallback(() => authService.logout(), [])
  const value = useMemo<StaffCtx>(() => {
    const isAdmin = user?.role === 'admin'
    const isProvider = user?.role === 'provider'
    return { loading, user, profile, profileLoading, isAdmin, isProvider, canOperate: isProvider && profile?.approvalStatus === 'approved', logout }
  }, [loading, user, profile, profileLoading, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStaff() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useStaff outside StaffProvider')
  return c
}

/** Farmer identity: Firebase anonymous uid / local demo id. Created on first use, no sign-up. */
export function useFarmerUid() {
  const [uid, setUid] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    authService.getFarmerUid().then((u) => alive && setUid(u)).catch((e) => alive && setError(e.message))
    return () => { alive = false }
  }, [])
  return { uid, error, loading: !uid && !error }
}
