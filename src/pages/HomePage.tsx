import { Link } from 'react-router-dom'
import { Mic, FileText, Tractor, ShieldCheck, Users, MapPinned, Languages } from 'lucide-react'
import { IS_DEMO } from '../services/config'

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="furrows" aria-hidden="true" />
        <div className="container" style={{ position: 'relative' }}>
          <p className="proto-tag" style={{ marginBottom: 14 }}>Junnar Taluka · Pune · Prototype</p>
          <h1>One network for farm machinery, for every farmer.</h1>
          <p className="lead">Speak your requirement in Marathi, Hindi or English. Nearby machinery owners see it, and neighbouring farmers’ needs are pooled so one trip can serve many.</p>
          <div className="hero-actions">
            <Link className="btn amber lg" to="/voice-request"><Mic size={26} /> Talk to Namma Aroura — Speak Your Requirement</Link>
            <Link className="btn secondary lg" to="/request"><FileText size={22} /> Fill a request manually</Link>
          </div>
          <p className="small" style={{ color: '#cbd6c3', marginTop: 14 }}>Voice runs in your browser (Chrome or Edge recommended) – it is a <strong>Browser Call Prototype</strong>, not a phone line. {IS_DEMO && 'Currently in demo mode with sample data.'}</p>
        </div>
      </section>

      <div className="container page stack">
        <section>
          <h2>How it works</h2>
          <ol className="steps">
            <li><strong>Tell us what you need.</strong><br />Answer 8 simple questions by voice, buttons or a form.</li>
            <li><strong>Providers see it.</strong><br />Matching machinery owners nearby get your request, emergencies first.</li>
            <li><strong>Compare a quote.</strong><br />A provider sends a price. You accept or decline.</li>
            <li><strong>Service &amp; feedback.</strong><br />Track the job to completion and rate the service.</li>
          </ol>
        </section>

        <section className="grid cols-3">
          <Link to="/farmer" className="card role-card"><Users color="var(--leaf-dark)" /><h3>I am a farmer</h3><p className="muted">Request machinery, see nearby availability and track your requests. No sign-up needed.</p></Link>
          <Link to="/provider" className="card role-card"><Tractor color="var(--leaf-dark)" /><h3>I own machinery</h3><p className="muted">Register your tractor, harvester or sprayer, see matching demand and send quotes.</p></Link>
          <Link to="/admin" className="card role-card"><ShieldCheck color="var(--leaf-dark)" /><h3>Admin / FPO</h3><p className="muted">Approve providers, watch demand vs supply and emergency requests by village.</p></Link>
        </section>

        <section className="grid cols-3">
          <div className="card flat"><Languages color="var(--amber-dark)" /><h3>Voice in your language</h3><p className="muted">मराठी, हिंदी and English. Every answer can also be tapped or typed.</p></div>
          <div className="card flat"><Users color="var(--amber-dark)" /><h3>Community demand pooling</h3><p className="muted">Nearby requests for the same work are grouped so owners can plan one trip. Groups are only potential until a provider accepts.</p></div>
          <div className="card flat"><MapPinned color="var(--amber-dark)" /><h3>Junnar map</h3><p className="muted">Village-level demand and provider locations on OpenStreetMap, with a list view always available.</p></div>
        </section>

        <section className="card flat">
          <h3>Honest notes</h3>
          <ul className="muted" style={{ margin: 0, paddingLeft: 20 }}>
            <li>Namma Aroura connects people; it cannot guarantee that machinery is available at a given time.</li>
            <li>Your voice is not recorded or stored. Only the request you confirm is saved. No phone number is collected.</li>
            <li>Payments are not part of this prototype.</li>
          </ul>
        </section>
      </div>
    </>
  )
}
