import { Link } from 'react-router-dom'
import { Mic, FileText, Tractor, ShieldCheck, Users, MapPinned, Languages } from 'lucide-react'
import { IS_DEMO } from '../services/config'
import { useI18n } from '../i18n/I18nProvider'
import { LanguageSelect } from '../components/common/LanguageSelect'

export default function HomePage() {
  const { t, lang, setLang } = useI18n()
  return (
    <>
      <section className="hero">
        <div className="furrows" aria-hidden="true" />
        <div className="container" style={{ position: 'relative' }}>
          <p className="proto-tag" style={{ marginBottom: 14 }}>{t('home.tag')}</p>
          <h1>{t('home.title')}</h1>
          <p className="lead">{t('home.lead')}</p>
          <div className="hero-actions">
            <Link className="btn amber lg" to="/voice-request"><Mic size={26} /> {t('home.cta.voice')}</Link>
            <Link className="btn secondary lg" to="/request"><FileText size={22} /> {t('home.cta.form')}</Link>
          </div>
          <p className="small" style={{ color: '#cbd6c3', marginTop: 14 }}>{t('home.note')} {IS_DEMO && 'Demo mode: sample data.'}</p>
          <div style={{ marginTop: 18, maxWidth: 420 }}><LanguageSelect value={lang} onChange={setLang} dark id="home-lang" /></div>
        </div>
      </section>

      <div className="container page stack">
        <section>
          <h2>{t('home.how')}</h2>
          <ol className="steps">
            <li>{t('home.s1')}</li>
            <li>{t('home.s2')}</li>
            <li>{t('home.s3')}</li>
            <li>{t('home.s4')}</li>
          </ol>
        </section>

        <section className="grid cols-3">
          <Link to="/farmer" className="card role-card"><Users color="var(--leaf-dark)" /><h3>{t('home.farmer')}</h3><p className="muted">{t('home.farmer.b')}</p></Link>
          <Link to="/provider" className="card role-card"><Tractor color="var(--leaf-dark)" /><h3>{t('home.provider')}</h3><p className="muted">Register your tractor, harvester or sprayer, see matching demand and send quotes.</p></Link>
          <Link to="/admin" className="card role-card"><ShieldCheck color="var(--leaf-dark)" /><h3>{t('home.admin')}</h3><p className="muted">Approve providers, watch demand vs supply and emergency requests by village.</p></Link>
        </section>

        <section className="grid cols-3">
          <div className="card flat"><Languages color="var(--amber-dark)" /><h3>{t('lang.label')}</h3><p className="muted">22 + English. Every answer can also be tapped or typed.</p></div>
          <div className="card flat"><Users color="var(--amber-dark)" /><h3>Community demand pooling</h3><p className="muted">Nearby requests for the same work are grouped so owners can plan one trip. Groups are only potential until a provider accepts.</p></div>
          <div className="card flat"><MapPinned color="var(--amber-dark)" /><h3>Map</h3><p className="muted">Demand and provider locations by State, District, Sub-district and Village on OpenStreetMap, with a list view always available.</p></div>
        </section>

        <section className="card flat">
          <h3>Honest notes</h3>
          <ul className="muted" style={{ margin: 0, paddingLeft: 20 }}>
            <li>{t('home.honest')}</li>
            <li>{t('consent.p3')}</li>
            <li>{t('consent.p4')}</li>
          </ul>
        </section>
      </div>
    </>
  )
}
