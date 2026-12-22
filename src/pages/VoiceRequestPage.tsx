import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Play, RotateCcw } from 'lucide-react'
import { useVoiceConversation } from '../hooks/useVoiceConversation'
import { CallScreen } from '../components/voice/CallScreen'
import { ConsentCard } from '../components/voice/ConsentCard'
import { LiveInfoPanel } from '../components/voice/LiveInfoPanel'
import { isCallActive } from '../features/voice/VoiceRequestMachine'
import { useI18n } from '../i18n/I18nProvider'

export default function VoiceRequestPage() {
  const { lang, setLang, t } = useI18n()
  const v = useVoiceConversation(lang)
  const { callState: st, session } = v
  const pre = st === 'idle' || st === 'consent'
  // changing the language in the top bar during a call also changes the call
  useEffect(() => {
    if (isCallActive(st) && st !== 'submitting' && session.language !== lang) void v.switchLanguage(lang)
  }, [lang]) // eslint-disable-line react-hooks/exhaustive-deps
  const canEdit = isCallActive(st) && st !== 'submitting' && st !== 'paused'

  return (
    <div className="voice-page">
      <div className="container">
        <div className="row between" style={{ marginBottom: 14 }}>
          <h1 style={{ fontSize: 'clamp(1.5rem,4vw,2.2rem)', margin: 0 }}>{t('home.cta.voice')}</h1>
          <Link to="/request" style={{ color: 'var(--paper)' }}>{t('home.cta.form')}</Link>
        </div>

        {pre ? (
          <>
            {v.saved && !v.saved.session.completed.includes('done' as never) && v.saved.session.completed.length > 0 && (
              <div className="info-panel" style={{ maxWidth: 640, margin: '0 auto 18px' }}>
                <h2>Continue your earlier call?</h2>
                <p>You were in the middle of a request ({v.saved.session.completed.length} answers saved in this browser tab). Nothing was submitted.</p>
                <div className="row">
                  <button className="btn amber" onClick={() => { setLang(v.saved!.session.language); v.begin(v.saved!.session.language, v.saved!.session.area, false, v.saved!.session) }}><Play size={18} /> Resume</button>
                  <button className="btn secondary" onClick={v.startFresh}><RotateCcw size={18} /> Start over</button>
                </div>
              </div>
            )}
            <ConsentCard language={lang} onLanguage={(l) => v.switchLanguage(l)} onStart={(area, consent) => { v.openConsent(); v.begin(lang, area, consent) }} />
            <p style={{ textAlign: 'center', marginTop: 16, color: '#cfd8c8', maxWidth: 640, marginInline: 'auto' }} className="small">
              {t('home.note')}
            </p>
          </>
        ) : (
          <div className="voice-grid">
            <CallScreen v={v} />
            <LiveInfoPanel session={session} canEdit={canEdit} onEdit={v.edit} />
          </div>
        )}
      </div>
    </div>
  )
}
