import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { authService } from '../services/repositories'
import { IS_DEMO } from '../services/config'
import { useStaff } from '../app/AuthContext'
import { Alert, Busy, Field, PageHeader } from '../components/common'
import { DEMO_ADMIN, DEMO_PROVIDER } from '../data/demoData'

export default function LoginPage() {
  const nav = useNavigate()
  const loc = useLocation()
  const staff = useStaff()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const as = (loc.state as { as?: string } | null)?.as

  useEffect(() => { if (staff.user) nav(staff.isAdmin ? '/admin' : '/provider', { replace: true }) }, [staff.user, staff.isAdmin, nav])

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null)
    try { await authService.login(email, password) } catch (er) { setErr((er as Error).message) } finally { setBusy(false) }
  }
  const fill = (c: { email: string; password: string }) => { setEmail(c.email); setPassword(c.password) }

  return (
    <div className="container page" style={{ maxWidth: 520 }}>
      <PageHeader title="Provider / admin sign in" subtitle={as ? `Please sign in to open the ${as} area.` : 'Farmers do not need an account.'} />
      <form onSubmit={submit} className="card flat">
        {err && <Alert kind="error">{err}</Alert>}
        <Field label="Email" htmlFor="em"><input id="em" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required /></Field>
        <Field label="Password" htmlFor="pw"><input id="pw" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required /></Field>
        <button className="btn" disabled={busy}>{busy ? <Busy label="Signing in…" /> : 'Sign in'}</button>
        <p style={{ marginTop: 14 }}>New machinery owner? <Link to="/provider/register">Register as a provider</Link></p>
      </form>
      {IS_DEMO && (
        <div className="alert warn">
          <strong>Demo accounts (sample only)</strong>
          <div className="row" style={{ marginTop: 8 }}>
            <button type="button" className="btn sm secondary" onClick={() => fill(DEMO_PROVIDER)}>Use sample provider</button>
            <button type="button" className="btn sm secondary" onClick={() => fill(DEMO_ADMIN)}>Use sample admin</button>
          </div>
          <p className="small" style={{ margin: '8px 0 0' }}>{DEMO_PROVIDER.email} / {DEMO_ADMIN.email} · password <code>demo1234</code></p>
        </div>
      )}
    </div>
  )
}
