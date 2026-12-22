import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Phone, FileText } from 'lucide-react'
import { useI18n } from '../../i18n/I18nProvider'
import { LanguageSelect } from '../common/LanguageSelect'
import { PlacePicker, type AreaSel } from '../location/PlacePicker'
import { aiConfigured } from '../../features/ai/aiConfig'
import { Alert } from '../common'
import type { AreaCtx } from '../../features/voice/ConversationEngine'
import type { Language } from '../../types/request'

/**
 * Consent + set-up before a call: language, where the farm is (state/district/sub-district), and EXPLICIT consent before any
 * audio is sent to Gemini. Declining keeps the whole flow available through buttons, typing and the manual form.
 */
export function ConsentCard({ language, onLanguage, onStart }: { language: Language; onLanguage: (l: Language) => void; onStart: (area: AreaCtx, aiConsent: boolean) => void }) {
  const { t, setLang } = useI18n()
  const [area, setArea] = useState<AreaSel | null>(null)
  const [agree, setAgree] = useState(false)
  const ai = aiConfigured()
  const change = (l: Language) => { setLang(l); onLanguage(l) }
  return (
    <section className="consent-card" aria-labelledby="consent-title">
      <h2 id="consent-title">{t('consent.title')}</h2>
      <LanguageSelect value={language} onChange={change} dark id="consent-lang" />
      <ul style={{ margin: '14px 0', paddingInlineStart: 20, display: 'grid', gap: 8 }}>
        <li>{t('consent.p1')}</li>
        {ai ? (<><li>{t('consent.p2')}</li><li>{t('consent.p3')}</li><li>{t('consent.p4')}</li></>) : <li>{t('consent.browserOnly')}</li>}
        <li>{t('consent.p5')}</li>
      </ul>
      {ai && <p className="small">{t('consent.aiNote')}</p>}
      <p style={{ fontWeight: 600 }}>{t('consent.pickArea')}</p>
      <div className="village-panel"><PlacePicker area={area} onArea={setArea} /></div>
      <label className="check" style={{ margin: '14px 0' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> <span>{ai ? t('consent.agree') : t('consent.agreeBrowser')}</span>
      </label>
      {!area && <Alert kind="info">{t('consent.needArea')}</Alert>}
      <div className="stack" style={{ marginTop: 12 }}>
        <button className="btn amber lg" disabled={!area || !agree} onClick={() => area && onStart(area, true)}><Phone size={20} /> {t('consent.start')}</button>
        <button className="btn secondary lg" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }} disabled={!area} onClick={() => area && onStart(area, false)}>{t('consent.noMic')}</button>
        <Link className="btn secondary lg" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }} to="/request"><FileText size={20} /> {t('consent.form')}</Link>
      </div>
    </section>
  )
}

export { LanguageSelect as LanguageSwitch }
