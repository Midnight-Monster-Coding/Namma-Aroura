import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bot, CheckCircle2, Mic, MicOff, Pause, Play, PhoneOff, RotateCcw, Send, Volume2, Keyboard, X, Pencil, ListChecks } from 'lucide-react'
import type { useVoiceConversation } from '../../hooks/useVoiceConversation'
import { isCallActive, type CallState } from '../../features/voice/VoiceRequestMachine'
import { COLLECT_ORDER } from '../../features/voice/ConversationFlow'
import { machineryLabel, urgencyLabel } from '../../data/machineryCategories'
import { formatDate } from '../../utils/dateUtils'
import { Alert, Busy, StatusBadge } from '../common'
import { LanguageSelect } from '../common/LanguageSelect'
import { SearchList } from '../location/SearchList'
import { useI18n } from '../../i18n/I18nProvider'
import { getLanguage } from '../../i18n/languages/registry'
import { hasPrompts, PROMPT_LANGUAGES, promptLang } from '../../features/voice/SpeechPrompts'
import { villageKeys } from '../../features/location/search'
import { isInhabited } from '../../features/location/types'
import type { TKey } from '../../i18n/i18n'

type Voice = ReturnType<typeof useVoiceConversation>
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const STATE_KEY: Record<CallState, TKey> = {
  idle: 'call.state.idle', consent: 'call.state.consent', speaking: 'call.state.speaking', listening: 'call.state.listening', processing: 'call.state.processing',
  clarifying: 'call.state.clarifying', paused: 'call.state.paused', confirming: 'call.state.confirming', submitting: 'call.state.submitting',
  completed: 'call.state.completed', error: 'call.state.error', ended: 'call.state.ended',
}

export function CallScreen({ v }: { v: Voice }) {
  const { t, lang: uiLang } = useI18n()
  const [text, setText] = useState('')
  const [pickList, setPickList] = useState(false)
  const [unlisted, setUnlisted] = useState('')
  const { callState: st, turn, session } = v
  const active = isCallActive(st)
  const paused = st === 'paused'
  const confirming = session.step === 'confirm' && (st === 'confirming' || st === 'listening' || st === 'clarifying' || st === 'speaking')
  const done = st === 'completed'
  const ended = st === 'ended'
  const noMic = v.sttMode === 'none'
  const showInput = v.manualOpen || noMic || session.step === 'farmerName'
  const stepNo = COLLECT_ORDER.filter((s) => session.completed.includes(s)).length
  const villageStep = session.step === 'village' || session.step === 'villagePick' || session.step === 'villageConfirm'
  const lg = getLanguage(session.language)
  const busy = st === 'submitting' || v.processing
  const stateText = v.processing ? t('call.state.processing') : v.micActive ? t(v.sttMode === 'gemini' ? 'call.state.recording' : 'call.state.listening') : t(STATE_KEY[st])

  useEffect(() => { if (!villageStep) setPickList(false) }, [villageStep])
  const send = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { v.submitText(text); setText('') } }
  const spokenOptions = PROMPT_LANGUAGES.filter((l) => v.speechOut.canSpeak(l).gemini || v.speechOut.canSpeak(l).browser)

  return (
    <div className="call-card">
      <div className="row between">
        <span className="proto-tag"><Bot size={14} /> {t('call.proto')}</span>
        <span className="timer" aria-label={t('call.timer')} role="timer">{mmss(v.elapsed)}</span>
      </div>

      <div className="row" style={{ marginTop: 16, gap: 16, flexWrap: 'nowrap' }}>
        <div className={`avatar ${v.micActive || st === 'speaking' ? 'live' : ''}`} aria-hidden="true"><Bot size={44} /></div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 700 }}>{t('call.assistant')}</div>
          <div className={`state-pill ${v.micActive ? 'listening' : st}`} role="status" aria-live="polite"><span className="dot" /> {stateText}</div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}><LanguageSelect value={session.language} onChange={v.switchLanguage} dark showCaps={false} id="call-lang" /></div>

      {v.notice && <div style={{ marginTop: 12 }}><Alert kind="info">{v.notice}</Alert></div>}
      {v.datasetError && <div style={{ marginTop: 12 }}><Alert kind="error">{t('err.dataset')}</Alert></div>}
      {!hasPrompts(session.language) && <div style={{ marginTop: 12 }}><Alert kind="info">{t('voice.promptsEnglish', { language: lg.englishName })}</Alert></div>}
      {v.aiStopped && <div style={{ marginTop: 12 }}><Alert kind="warn">{t('call.aiStopped')}</Alert></div>}
      {v.voiceIssue && v.voiceIssue !== 'empty' && (
        <div style={{ marginTop: 12 }}>
          <Alert kind="warn">
            {t('voice.noVoiceNotice', { language: getLanguage(promptLang(session.language)).englishName })}
            <div style={{ marginTop: 8 }}>
              <label className="small" htmlFor="spoken-alt">{t('voice.chooseSpoken')}</label>{' '}
              <select id="spoken-alt" value="" onChange={(e) => e.target.value && v.switchLanguage(e.target.value as never)}>
                <option value="">{t('common.choose')}</option>
                {spokenOptions.filter((l) => l !== session.language).map((l) => <option key={l} value={l}>{getLanguage(l).nativeName}</option>)}
              </select>
            </div>
          </Alert>
        </div>
      )}

      <div className="progress" aria-label={t('call.progress', { done: stepNo, total: COLLECT_ORDER.length })}>
        {COLLECT_ORDER.map((s, i) => <span key={s} className={session.completed.includes(s) ? 'done' : i === stepNo && active ? 'now' : ''} />)}
      </div>

      {done && v.result ? <Completed v={v} /> : (
        <>
          <div className="question" aria-live="polite" lang={promptLang(session.language).slice(0, 2)}>{turn?.say || '…'}</div>

          <div className="heard" aria-live="polite">
            {v.interim ? <>🎤 {v.interim}</> : v.processing ? <Busy label={t('call.processingHint')} /> : v.micActive ? t('call.state.recording') : <span className="muted" style={{ color: '#b9c4b3' }}>
              {session.step === 'farmerName' ? t('call.nameTyped') : v.sttMode === 'gemini' ? t('call.micTap') : v.sttMode === 'browser' ? t('call.micTapBrowser') : t('call.heard')}</span>}
          </div>

          {v.heard && !v.processing && (
            <div className={`heard-box ${v.heard.needsCheck ? 'check' : ''}`}>
              <div className="small">{t('call.heardLabel')}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 600 }} lang={lg.htmlLang}>{v.heard.text || '…'}</div>
              {v.heard.needsCheck && <div className="small">{t('call.checkIt')}</div>}
              <button className="link-btn" style={{ color: '#e8e4d6' }} onClick={() => { setText(v.heard!.text); v.setManualOpen(true) }}><Pencil size={14} /> {t('call.edit')}</button>
            </div>
          )}

          {v.error && <div style={{ marginTop: 10 }}><Alert kind="error">{v.error}</Alert></div>}
          {v.submitError && <div style={{ marginTop: 10 }}><Alert kind="error"><strong>{t('call.notSaved')}</strong> {v.submitError} {t('call.retryHint')}</Alert></div>}
          {st === 'submitting' && <Alert kind="info"><Busy label={t('call.state.submitting')} /></Alert>}

          {turn && turn.choices.length > 0 && active && !paused && (
            <div style={{ marginTop: 14 }}>
              <div className="small" style={{ marginBottom: 6, color: '#cfd8c8' }}>{t('call.tapAnswer')}</div>
              <div className="chips" role="group" aria-label={t('call.answers')}>
                {turn.choices.map((c) => <button key={c.value} className="chip" onClick={() => v.choose(c.value, c.label)}>{c.label}</button>)}
              </div>
            </div>
          )}

          {villageStep && active && !paused && v.villages && (
            <div style={{ marginTop: 12 }}>
              {!pickList ? <button className="btn secondary" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }} onClick={() => setPickList(true)}><ListChecks size={18} /> {t('call.chooseVillageList')}</button> : (
                <div className="village-panel stack">
                  <SearchList items={[...v.villages.filter(isInhabited), ...v.villages.filter((x) => !isInhabited(x))]} keyOf={(x) => x.code}
                    title={(x) => (x.local && x.local !== x.name ? `${x.name} · ${x.local}` : x.name)} subtitle={(x) => `LGD ${x.code}`} searchKeys={villageKeys}
                    onPick={(x) => { setPickList(false); v.pickVillage(x) }} placeholder={t('loc.search')} emptyText={t('err.villageNotFound')} ariaLabel={t('loc.village')} height={240} />
                  <div className="field"><label htmlFor="unl">{t('loc.altName')}</label>
                    <input id="unl" value={unlisted} maxLength={60} onChange={(e) => setUnlisted(e.target.value)} />
                    <span className="hint">{t('loc.altHint')}</span></div>
                  <div className="row">
                    <button className="btn" disabled={unlisted.trim().length < 2} onClick={() => { setPickList(false); v.pickUnlisted(unlisted); setUnlisted('') }}>{t('loc.notListed')}</button>
                    <button className="btn secondary" onClick={() => setPickList(false)}><X size={16} /> {t('common.cancel')}</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {confirming && active && !paused && (
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn amber lg" onClick={v.confirmSubmit}><CheckCircle2 /> {t('call.confirm')}</button>
              <span className="small" style={{ color: '#cfd8c8' }}>{t('call.confirmHint')}</span>
            </div>
          )}

          {showInput && active && !paused && (
            <form onSubmit={send} className="row" style={{ marginTop: 14, flexWrap: 'nowrap' }}>
              <label className="sr-only" htmlFor="typed">{t('call.typeLabel')}</label>
              <input id="typed" type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('call.typePlaceholder')} autoComplete="off" lang={lg.htmlLang} maxLength={300} />
              <button className="btn amber" type="submit" aria-label={t('call.send')}><Send size={18} /></button>
            </form>
          )}
          {!showInput && active && !paused && <button className="link-btn" style={{ color: '#e8e4d6', marginTop: 8 }} onClick={() => v.setManualOpen(true)}><Keyboard size={14} /> {t('call.type')}</button>}

          {ended && (
            <div style={{ marginTop: 14 }}>
              <Alert kind="warn">{t('call.endedNote')}</Alert>
              <div className="row">
                <button className="btn amber" onClick={() => v.begin(session.language, session.area, v.aiConsent, session)}><Play size={18} /> {t('call.resumeCall')}</button>
                <button className="btn secondary" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }} onClick={v.startFresh}><RotateCcw size={18} /> {t('call.startOver')}</button>
              </div>
            </div>
          )}

          {active && (
            <div className="controls">
              <button className="round-btn" onClick={v.replay} disabled={paused || busy} aria-label={t('call.replay')} title={t('call.replay')}><Volume2 /></button>
              <button className={`mic-btn ${v.micActive ? 'on' : ''}`} onClick={v.micPress} disabled={paused || busy || noMic || v.micBlocked && v.sttMode === 'browser'}
                aria-label={v.micActive ? t('call.micStop') : t('call.micStart')} title={noMic ? t('call.noMic') : v.micActive ? t('call.micStop') : t('call.micStart')}>
                {v.micActive ? <MicOff size={40} /> : <Mic size={40} />}
              </button>
              {v.micActive && v.sttMode === 'gemini' && <button className="round-btn" onClick={v.cancelRecording} aria-label={t('call.micCancel')} title={t('call.micCancel')}><X /></button>}
              {paused
                ? <button className="round-btn" onClick={v.resume} aria-label={t('call.resume')} title={t('call.resume')}><Play /></button>
                : <button className="round-btn" onClick={v.pause} disabled={busy} aria-label={t('call.pause')} title={t('call.pause')}><Pause /></button>}
              <button className="round-btn hangup" onClick={v.hangUp} disabled={st === 'submitting'} aria-label={t('call.hangup')} title={t('call.hangup')}><PhoneOff size={30} /></button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Completed({ v }: { v: Voice }) {
  const { t } = useI18n()
  const r = v.result!
  const l = r.language
  return (
    <div className="info-panel" style={{ marginTop: 16 }}>
      <div className="row"><CheckCircle2 color="var(--ok)" size={30} /><h2 style={{ margin: 0 }}>{t('result.title')}</h2></div>
      <p lang={getLanguage(l).htmlLang} style={{ fontSize: '1.1rem', fontWeight: 600 }}>{v.turn?.say}</p>
      <dl className="kv">
        <dt>{t('result.id')}</dt><dd className="mono" style={{ wordBreak: 'break-all' }}>{r.id}</dd>
        <dt>{t('field.machineryType')}</dt><dd>{machineryLabel(r.machineryType, l)}</dd>
        <dt>{t('field.village')}</dt><dd>{r.place ? `${r.place.villageName}, ${r.place.subDistrictName}, ${r.place.districtName}` : r.village}</dd>
        <dt>{t('field.requiredDate')}</dt><dd>{formatDate(r.requiredDate)}</dd>
        <dt>{t('field.urgency')}</dt><dd>{urgencyLabel(r.urgency, l)}</dd>
        <dt>{t('call.status')}</dt><dd><StatusBadge status={r.status} /></dd>
      </dl>
      <p className="small muted">{t('result.noGuarantee')}</p>
      <div className="row">
        <Link className="btn" to={`/requests/${r.id}`}>{t('result.track')}</Link>
        <Link className="btn secondary" to="/farmer">{t('result.mine')}</Link>
        <button className="btn secondary" onClick={v.startFresh}>{t('result.new')}</button>
      </div>
    </div>
  )
}
