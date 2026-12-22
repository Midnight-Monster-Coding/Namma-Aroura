import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { authService } from '../services/repositories'
import { Alert, Busy, Field, PageHeader } from '../components/common'
import { PlacePicker, type AreaSel } from '../components/location/PlacePicker'
import { ServiceAreaPicker } from '../components/location/ServiceAreaPicker'
import type { Place, ServiceArea } from '../features/location/types'
import { areaLabel } from '../features/location/place'

export default function ProviderRegistrationPage() {
  const nav = useNavigate()
  const [f, setF] = useState({ displayName: '', businessName: '', email: '', password: '', phoneNumber: '', description: '' })
  const [area, setArea] = useState<AreaSel | null>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const [areas, setAreas] = useState<ServiceArea[]>([])
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(null)
    const v: Record<string, string> = {}
    if (f.displayName.trim().length < 2) v.displayName = 'Owner name is required'
    if (f.businessName.trim().length < 2) v.businessName = 'Business or service name is required'
    if (!/^\S+@\S+\.\S+$/.test(f.email)) v.email = 'Enter a valid email'
    if (f.password.length < 6) v.password = 'At least 6 characters'
    if (!/^[0-9+\- ]{8,15}$/.test(f.phoneNumber)) v.phoneNumber = 'Enter a valid contact number'
    if (!place) v.place = 'Choose your home village'
    if (areas.length === 0) v.serviceArea = 'Add at least one service area'
    setErrs(v)
    if (Object.keys(v).length) return
    setBusy(true)
    try { await authService.registerProvider({ ...f, village: place!.villageName, place: place!, serviceAreas: areas, serviceArea: areas.map(areaLabel).join('; ').slice(0, 300), displayName: f.displayName.trim(), businessName: f.businessName.trim() }); nav('/provider') } catch (er) { setErr((er as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="container page" style={{ maxWidth: 820 }}>
      <PageHeader title="Register as a service provider" subtitle="An administrator approves new providers before they can list machinery or quote." />
      <form onSubmit={submit} className="card flat" noValidate>
        <div className="form-grid">
          <Field label="Owner name" htmlFor="r1" error={errs.displayName}><input id="r1" type="text" value={f.displayName} onChange={set('displayName')} autoComplete="name" /></Field>
          <Field label="Business / service name" htmlFor="r2" error={errs.businessName}><input id="r2" type="text" value={f.businessName} onChange={set('businessName')} /></Field>
          <Field label="Email" htmlFor="r3" error={errs.email}><input id="r3" type="email" value={f.email} onChange={set('email')} autoComplete="username" /></Field>
          <Field label="Password" htmlFor="r4" error={errs.password}><input id="r4" type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /></Field>
          <Field label="Contact number" htmlFor="r6" error={errs.phoneNumber} hint="Visible to Namma Aroura administrators only"><input id="r6" type="tel" value={f.phoneNumber} onChange={set('phoneNumber')} /></Field>
        </div>
        <fieldset><legend>Home village (where your machinery is based)</legend>
          <PlacePicker area={area} onArea={setArea} withVillage place={place} onPlace={setPlace} />
          {errs.place && <span className="err" role="alert">{errs.place}</span>}
        </fieldset>
        <fieldset><legend>Service areas (districts, sub-districts or villages you travel to)</legend>
          <ServiceAreaPicker value={areas} onChange={setAreas} />
          {errs.serviceArea && <span className="err" role="alert">{errs.serviceArea}</span>}
        </fieldset>
        <Field label="Description" htmlFor="r8"><textarea id="r8" value={f.description} onChange={set('description')} maxLength={500} /></Field>
        {err && <Alert kind="error">{err}</Alert>}
        {Object.keys(errs).length > 0 && <Alert kind="error">{Object.values(errs).join(' · ')}</Alert>}
        <button className="btn lg" disabled={busy}>{busy ? <Busy label="Registering…" /> : 'Register'}</button>
        <p style={{ marginTop: 14 }}>Already registered? <Link to="/login">Sign in</Link></p>
      </form>
    </div>
  )
}
