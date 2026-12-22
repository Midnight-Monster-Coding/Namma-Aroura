import { useI18n } from '../../i18n/I18nProvider'
import { LANGUAGES, getLanguage, sttStatus, ttsStatus, type LanguageCode, type Support } from '../../i18n/languages/registry'
import { hasPrompts } from '../../features/voice/SpeechPrompts'

const cls: Record<Support, string> = { supported: 'ok', experimental: 'warn', unavailable: 'bad' }

/** Honest per-language capability badges: interface, speaking to the app, and the app speaking back are independent. */
export function CapabilityBadges({ lang, dark }: { lang: LanguageCode; dark?: boolean }) {
  const { t } = useI18n()
  const e = getLanguage(lang)
  const ui = e.ui.status === 'english-fallback' ? t('lang.fallback') : e.ui.status === 'machine-draft' ? t('lang.draft') : null
  const stt = sttStatus(lang), tts = ttsStatus(lang)
  const label = (s: Support) => t(`cap.${s}` as const)
  return (
    <div className="cap-badges" style={dark ? { color: '#e8e4d6' } : undefined}>
      <span className={`cap ${cls[stt]}`}>{t('cap.speak')}: {label(stt)}</span>
      <span className={`cap ${cls[tts]}`}>{t('cap.hear')}: {label(tts)}</span>
      <span className="cap warn">{t('cap.type')}</span>
      {ui && <span className="small" style={{ flexBasis: '100%' }}>{ui}</span>}
      {!hasPrompts(lang) && lang !== 'en-IN' && <span className="small" style={{ flexBasis: '100%' }}>{t('voice.promptsEnglish', { language: e.englishName })}</span>}
    </div>
  )
}

export function LanguageSelect({ value, onChange, dark, showCaps = true, id = 'ui-lang' }: { value: LanguageCode; onChange: (l: LanguageCode) => void; dark?: boolean; showCaps?: boolean; id?: string }) {
  const { t } = useI18n()
  return (
    <div className="lang-select">
      <label htmlFor={id} className="small" style={dark ? { color: '#e8e4d6' } : undefined}>{t('lang.label')}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as LanguageCode)}>
        {LANGUAGES.filter((l) => hasPrompts(l.id)).map((l) => <option key={l.id} value={l.id}>{l.nativeName}{l.id === 'en-IN' ? '' : ` (${l.englishName})`}</option>)}
      </select>
      {showCaps && <CapabilityBadges lang={value} dark={dark} />}
    </div>
  )
}
