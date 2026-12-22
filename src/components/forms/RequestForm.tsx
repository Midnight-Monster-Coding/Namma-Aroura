import { useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import type { LandUnit, MachineryType, NewRequestInput, Operation, Urgency } from '../../types/request'
import { MACHINERY, OPERATIONS, URGENCY, pickLabel, type L3 } from '../../data/machineryCategories'
import { addDays, toISODate } from '../../utils/dateUtils'
import { validateNewRequest, VAL_MESSAGES, type ValCode, type ValidationErrors } from '../../features/requests/requestValidation'
import { requestService } from '../../features/requests/requestService'
import { Alert, Busy, Field } from '../common'
import { LanguageSelect } from '../common/LanguageSelect'
import { PlacePicker, type AreaSel } from '../location/PlacePicker'
import { useI18n } from '../../i18n/I18nProvider'
import type { Place } from '../../features/location/types'
import type { TKey } from '../../i18n/i18n'

/** Manual request form – same fields, same validation and the same requestService as the voice call. */
export function RequestForm() {
  const nav = useNavigate()
  const { t, lang, setLang } = useI18n()
  const today = toISODate(new Date())
  const [area, setArea] = useState<AreaSel | null>(null)
  const [place, setPlace] = useState<Place | null>(null)
  const [machineryType, setMachinery] = useState<MachineryType | ''>('')
  const [operation, setOperation] = useState<Operation | ''>('')
  const [landArea, setLandArea] = useState('')
  const [landUnit, setLandUnit] = useState<LandUnit | ''>('acre')
  const [requiredDate, setDate] = useState(toISODate(addDays(new Date(), 1)))
  const [urgency, setUrgency] = useState<Urgency>('normal')
  const [budget, setBudget] = useState('')
  const [name, setName] = useState('')
  const [consent, setConsent] = useState(false)
  const label = (l: L3) => (lang === 'en-IN' || !l[lang] ? l['en-IN'] : `${l['en-IN']} / ${pickLabel(l, lang)}`)
  const [errors, setErrors] = useState<ValidationErrors>({})
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const idRef = useRef<string>(`req-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`)
  const msg = (c?: ValCode) => (c ? t(`val.${c}` as TKey) || VAL_MESSAGES[c] : undefined)

  const build = (): Partial<NewRequestInput> => ({
    source: 'manual_web', language: lang, farmerName: name.trim() || null,
    place: place ?? undefined, village: place?.villageName ?? '', villageMatched: place?.villageListed ?? false,
    machineryType: (machineryType || undefined) as MachineryType, operation: (operation || undefined) as Operation,
    landArea: landArea === '' ? undefined : Number(landArea), landUnit: (landUnit || undefined) as LandUnit,
    requiredDate, urgency, budgetAmount: budget.trim() === '' ? null : Number(budget), consentGiven: consent,
  })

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
      setSubmitError((err as Error).message || t('err.submit'))
    } finally { setBusy(false) }
  }

  const hasErrors = Object.keys(errors).length > 0
  const placeErr = msg(errors.place ?? errors.village ?? errors.villageMatched)
  return (
    <form onSubmit={onSubmit} noValidate className="card flat">
      <div style={{ marginBottom: 14 }}><LanguageSelect value={lang} onChange={setLang} id="form-lang" /></div>
      {hasErrors && <div id="form-errors" tabIndex={-1}><Alert kind="error">{t('form.fixErrors')}</Alert></div>}
      {submitError && <Alert kind="error"><strong>{t('form.notSaved')}</strong> {submitError}</Alert>}

      <fieldset>
        <legend>{t('form.location')}</legend>
        <PlacePicker area={area} onArea={setArea} withVillage place={place} onPlace={setPlace} />
        {placeErr && <span className="err" role="alert">{placeErr}</span>}
        {place && !place.villageListed && <Alert kind="info">{t('loc.review')}: {place.villageName}</Alert>}
      </fieldset>

      <div className="form-grid">
        <Field label={t('form.machinery')} htmlFor="f-mach" error={msg(errors.machineryType)}>
          <select id="f-mach" value={machineryType} onChange={(e) => setMachinery(e.target.value as MachineryType)} aria-invalid={!!errors.machineryType}>
            <option value="">{t('form.choose')}</option>
            {MACHINERY.map((m) => <option key={m.id} value={m.id}>{label(m.label)}</option>)}
          </select>
        </Field>
        <Field label={t('form.operation')} htmlFor="f-op" error={msg(errors.operation)}>
          <select id="f-op" value={operation} onChange={(e) => setOperation(e.target.value as Operation)} aria-invalid={!!errors.operation}>
            <option value="">{t('form.choose')}</option>
            {OPERATIONS.map((o) => <option key={o.id} value={o.id}>{label(o.label)}</option>)}
          </select>
        </Field>
        <Field label={t('form.landSize')} htmlFor="f-area" error={msg(errors.landArea ?? errors.landUnit)}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="f-area" type="number" inputMode="decimal" min="0" step="0.1" value={landArea} onChange={(e) => setLandArea(e.target.value)} aria-invalid={!!errors.landArea} placeholder="1.5" />
            <select aria-label={t('form.landSize')} value={landUnit} onChange={(e) => setLandUnit(e.target.value as LandUnit)} style={{ maxWidth: 150 }}>
              <option value="acre">{t('unit.acre')}</option><option value="hectare">{t('unit.hectare')}</option>
            </select>
          </div>
        </Field>
        <Field label={t('form.date')} htmlFor="f-date" error={msg(errors.requiredDate)}>
          <input id="f-date" type="date" min={today} value={requiredDate} onChange={(e) => setDate(e.target.value)} aria-invalid={!!errors.requiredDate} />
        </Field>
        <Field label={t('form.budget')} htmlFor="f-budget" error={msg(errors.budgetAmount)} hint={t('form.budgetHint')}>
          <input id="f-budget" type="number" inputMode="numeric" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>
        <Field label={t('form.name')} htmlFor="f-name" error={msg(errors.farmerName)}>
          <input id="f-name" type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </Field>
      </div>

      <fieldset>
        <legend>{t('form.urgency')}</legend>
        <div className="chips">
          {URGENCY.map((u) => <button type="button" key={u.id} className="chip" aria-pressed={urgency === u.id} onClick={() => setUrgency(u.id)}>{label(u.label)}</button>)}
        </div>
        {urgency === 'emergency' && <p className="small muted" style={{ marginTop: 6 }}>{t('form.emergencyNote')}</p>}
      </fieldset>

      <div className="field">
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontWeight: 500 }}>
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 22, height: 22, marginTop: 3 }} aria-invalid={!!errors.consentGiven} />
          <span>{t('form.consent')}</span>
        </label>
        {errors.consentGiven && <span className="err" role="alert">{msg(errors.consentGiven)}</span>}
      </div>

      <button className="btn lg" type="submit" disabled={busy}>{busy ? <Busy label={t('form.saving')} /> : t('form.submit')}</button>
    </form>
  )
}
