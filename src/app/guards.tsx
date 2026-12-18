import type { ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useStaff } from './AuthContext'
import { Alert, Loading } from '../components/common'

/** UI convenience only – real enforcement is in firestore.rules. */
export function RequireProvider({ children, needApproved }: { children: ReactNode; needApproved?: boolean }) {
  const s = useStaff()
  const loc = useLocation()
  if (s.loading || (s.user && s.profileLoading)) return <div className="container page"><Loading /></div>
  if (!s.user) return <Navigate to="/login" state={{ from: loc.pathname, as: 'provider' }} replace />
  if (s.isAdmin) return <div className="container page"><Alert kind="info">You are signed in as administrator. <Link to="/admin">Go to the admin dashboard</Link>.</Alert></div>
  if (!s.profile) return <div className="container page"><Alert kind="warn">No provider profile found for this account. <Link to="/provider/register">Register as a provider</Link>.</Alert></div>
  if (needApproved && !s.canOperate) return <div className="container page"><Alert kind="warn">Your provider account is <strong>{s.profile.approvalStatus}</strong>. This section opens after an administrator approves it. <Link to="/provider">Back</Link></Alert></div>
  return <>{children}</>
}
export function RequireAdmin({ children }: { children: ReactNode }) {
  const s = useStaff()
  const loc = useLocation()
  if (s.loading) return <div className="container page"><Loading /></div>
  if (!s.user) return <Navigate to="/login" state={{ from: loc.pathname, as: 'admin' }} replace />
  if (!s.isAdmin) return <div className="container page"><Alert kind="error">This account is not an administrator.</Alert></div>
  return <>{children}</>
}
