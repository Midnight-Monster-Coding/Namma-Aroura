import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { FlaskConical, Map as MapIcon, Mic, Sprout, Tractor, ShieldCheck, LogOut } from 'lucide-react'
import { IS_DEMO } from '../../services/config'
import { backend } from '../../services/repositories'
import { useStaff } from '../../app/AuthContext'
import { useI18n } from '../../i18n/I18nProvider'
import { LanguageSelect } from '../common/LanguageSelect'

const Logo = () => (
  <svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#d99a35" /><path d="M14 44c10-2 18-10 20-26 8 4 14 12 12 22-2 8-10 12-18 10" fill="none" stroke="#18372B" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" /><path d="M14 44c6-6 12-10 20-14" fill="none" stroke="#18372B" strokeWidth="4" strokeLinecap="round" /></svg>
)

export function AppLayout() {
  const { pathname } = useLocation()
  const staff = useStaff()
  const voice = pathname.startsWith('/voice-request')
  const { lang, setLang } = useI18n()
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand" aria-label="Namma Aroura home"><Logo /> Namma Aroura</Link>
          <nav className="nav" aria-label="Main">
            <NavLink to="/farmer"><Sprout size={18} /> Farmer</NavLink>
            <NavLink to="/provider"><Tractor size={18} /> Provider</NavLink>
            <NavLink to="/admin"><ShieldCheck size={18} /> Admin / FPO</NavLink>
            <NavLink to="/map"><MapIcon size={18} /> Map</NavLink>
            <NavLink to="/voice-request"><Mic size={18} /> Talk</NavLink>
            <span className="nav-lang"><LanguageSelect value={lang} onChange={setLang} showCaps={false} id="nav-lang" /></span>
            {staff.user && <a href="#logout" onClick={(e) => { e.preventDefault(); staff.logout() }}><LogOut size={18} /> Sign out</a>}
          </nav>
        </div>
      </header>
      {IS_DEMO && (
        <div className="demo-banner" role="note">
          <div className="container">
            <span><FlaskConical size={15} style={{ verticalAlign: '-2px' }} /> <strong>DEMO MODE</strong> — sample data, saved only in this browser. Not real farmers, providers or field measurements.</span>
            {backend.resetDemo && <button onClick={() => { if (confirm('Reset all demo data in this browser?')) { backend.resetDemo!(); location.reload() } }}>Reset demo data</button>}
          </div>
        </div>
      )}
      <main id="main"><Outlet /></main>
      {!voice && (
        <footer className="site-footer">
          <div className="container">
            Namma Aroura prototype for India. Voice requests run in your <strong>browser</strong> (microphone recording, with Gemini AI or your browser’s speech service) — this is not a telephone line. Built on free tiers only: Firebase Spark, the Gemini free tier and OpenStreetMap all have usage limits.
            Map data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors.
          </div>
        </footer>
      )}
    </>
  )
}
