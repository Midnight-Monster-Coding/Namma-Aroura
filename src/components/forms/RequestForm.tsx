import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { LandUnit, MachineryType, NewRequestInput, Operation, Urgency } from '../../types/request'
import { MACHINERY, OPERATIONS, URGENCY } from '../../data/machineryCategories'
import { VILLAGES } from '../../data/villageData'
import { addDays, toISODate } from '../../utils/dateUtils'
import { validateNewRequest, type ValidationErrors } from '../../features/requests/requestValidation'
import { requestService } from '../../features/requests/requestService'
import { Alert, Busy, Field } from '../common'
import type { Language } from '../../types/request'

const FORM_LANGS: { id: Language; label: string }[] = [
  { id: 'mr-IN', label: 'मराठी' }, { id: 'hi-IN', label: 'हिंदी' }, { id: 'kn-IN', label: 'ಕನ್ನಡ' }, { id: 'bn-IN', label: 'বাংলা' }, { id: 'en-IN', label: 'English only' },
]

const OTHER = '__other__'

/** Manual request form – same fields and the same requestService as the voice call. */
export function RequestForm() {
  const nav = useNavigate()
  const today = toISODate(new Date())
  const [village, setVillage] = useState('Junnar')
  const [otherVillage, setOtherVillage] = useState('')
  const [machineryType, setMachinery] = useState<MachineryType | ''>('')
  const [operation, setOperation] = useState<Operation | ''>('')
  const [landArea, setLandArea] = useState('')
  const [landUnit, setLandUnit] = useState<LandUnit | ''>('acre')
  const [requiredDate, setDate] = useState(toISODate(addDays(new Date(), 1)))
  const [urgency, setUrgency] = useState<Urgency>('normal')
  const [budget, setBudget] = useState('')
  const [name, setName] = useState('')
  const [consent, setConsent] = useState(false)
  const [lang, setLang] = useState<Language>('mr-IN')
  const second = (l: Record<Language, string>) => (lang === 'en-IN' ? l['en-IN'] : `${l['en-IN']} / ${l[lang]}`)
  const [errors, setErrors] = useState<ValidationErrors>({})
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const idRef = useRef<string>(`req-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`)

  const build = (): Partial<NewRequestInput> => {
    const isOther = village === OTHER
    return {
      source: 'manual_web', language: lang, farmerName: name.trim() || null,
      village: (isOther ? otherVillage : village).trim(), villageMatched: !isOther,
      machineryType: (machineryType || undefined) as MachineryType, operation: (operation || undefined) as Operation,
      landArea: landArea === '' ? undefined : Number(landArea), landUnit: (landUnit || undefined) as LandUnit,
      requiredDate, urgency, budgetAmount: budget.trim() === '' ? null : Number(budget), consentGiven: consent,
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitError(null)
    const input = build()
    const errs = validateNewRequest(input)
    setErrors(errs)
    if (Object.keys(errs).length) { document.getElementById('form-errors')?.focus(); return }
    setBusy(true)
    try {
      const r = await requestService.createRequest(input as NewRequestInput, idRef.current)
      nav(`/requests/${r.id}`, { state: { justCreated: true } })
    } catch (err) {
      setSubmitError((err as Error).message)
    } finally { setBusy(false) }
  }

  const hasErrors = Object.keys(errors).length > 0
  return (
    <form onSubmit={onSubmit} noValidate className="card flat">
      <div className="chips" role="group" aria-label="Form language / भाषा" style={{ marginBottom: 12 }}>
        {FORM_LANGS.map((l) => <button type="button" key={l.id} className="chip" aria-pressed={lang === l.id} onClick={() => setLang(l.id)}>{l.label}</button>)}
      </div>
      {hasErrors && <div id="form-errors" tabIndex={-1}><Alert kind="error">Please fix the highlighted fields.</Alert></div>}
      {submitError && <Alert kind="error"><strong>Not saved.</strong> {submitError}</Alert>}

      <div className="form-grid">
        <Field label="Village" htmlFor="f-village" error={errors.village}>
          <select id="f-village" value={village} onChange={(e) => setVillage(e.target.value)} aria-invalid={!!errors.village}>
            {VILLAGES.map((v) => <option key={v.id} value={v.name}>{v.name} ({v.nameMr})</option>)}
            <option value={OTHER}>Other village (type below)</option>
          </select>
        </Field>
        {village === OTHER && (
          <Field label="Village name" htmlFor="f-village2" error={errors.village}>
            <input id="f-village2" type="text" value={otherVillage} onChange={(e) => setOtherVillage(e.target.value)} aria-invalid={!!errors.village} />
          </Field>
        )}
        <Field label="Machinery required" htmlFor="f-mach" error={errors.machineryType}>
          <select id="f-mach" value={machineryType} onChange={(e) => setMachinery(e.target.value as MachineryType)} aria-invalid={!!errors.machineryType}>
            <option value="">Choose…</option>
            {MACHINERY.map((m) => <option key={m.id} value={m.id}>{second(m.label)}</option>)}
          </select>
        </Field>
        <Field label="Agricultural operation" htmlFor="f-op" error={errors.operation}>
          <select id="f-op" value={operation} onChange={(e) => setOperation(e.target.value as Operation)} aria-invalid={!!errors.operation}>
            <option value="">Choose…</option>
            {OPERATIONS.map((o) => <option key={o.id} value={o.id}>{second(o.label)}</option>)}
          </select>
        </Field>
        <Field label="Land size" htmlFor="f-area" error={errors.landArea ?? errors.landUnit}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="f-area" type="number" inputMode="decimal" min="0" step="0.1" value={landArea} onChange={(e) => setLandArea(e.target.value)} aria-invalid={!!errors.landArea} placeholder="e.g. 1.5" />
            <select aria-label="Land unit" value={landUnit} onChange={(e) => setLandUnit(e.target.value as LandUnit)} style={{ maxWidth: 140 }}>
              <option value="acre">acre</option><option value="hectare">hectare</option>
            </select>
          </div>
        </Field>
        <Field label="Date needed" htmlFor="f-date" error={errors.requiredDate}>
          <input id="f-date" type="date" min={today} value={requiredDate} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.requiredDate} />
        </Field>
        <Field label="Approximate budget (₹) – optional" htmlFor="f-budget" error={errors.budgetAmount} hint="Leave empty if not decided">
          <input id="f-budget" type="number" inputMode="numeric" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <Field label="Your name – optional" htmlFor="f-name" error={errors.farmerName}>
          <input id="f-name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </Field>
      </div>

      <fieldset>
        <legend>Urgency</legend>
        <div className="chips">
          {URGENCY.map((u) => (
            <button type="button" key={u.id} className="chip" aria-pressed={urgency === u.id} onClick={() => setUrgency(u.id)}>{lang === 'en-IN' ? u.label['en-IN'] : `${u.label['en-IN']} · ${u.label[lang]}`}</button>
          ))}
        </div>
        {urgency === 'emergency' && <p className="small muted" style={{ marginTop: 6 }}>Emergency requests are highlighted to providers. Namma Aroura cannot guarantee immediate service.</p>}
      </fieldset>

      <div className="field">
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 22, height: 22, marginTop: 3 }} aria-invalid={!!errors.consentGiven} />
          <span>I agree that these request details (village, machinery, work, land size, date) will be shown to Namma Aroura service providers and administrators. No phone number is collected.</span>
        </label>
        {errors.consentGiven && <span className="err" role="alert">{errors.consentGiven}</span>}
      </div>

      <button className="btn lg" type="submit" disabled={busy}>{busy ? <Busy label="Saving…" /> : 'Submit request'}</button>
    </form>
  )
}
