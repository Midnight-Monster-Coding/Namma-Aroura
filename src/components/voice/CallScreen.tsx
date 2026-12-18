import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bot, CheckCircle2, Mic, MicOff, Pause, Play, PhoneOff, RotateCcw, Send, Volume2, Keyboard } from 'lucide-react'
import type { useVoiceConversation } from '../../hooks/useVoiceConversation'
import { STATE_LABEL, isCallActive } from '../../features/voice/VoiceRequestMachine'
import { COLLECT_ORDER } from '../../features/voice/ConversationFlow'
import { machineryLabel, urgencyLabel } from '../../data/machineryCategories'
import { formatDate } from '../../utils/dateUtils'
import { Alert, Busy, StatusBadge } from '../common'
import { LanguageSwitch } from './ConsentCard'

type Voice = ReturnType<typeof useVoiceConversation>
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

export function CallScreen({ v }: { v: Voice }) {
  const [text, setText] = useState('')
  const { callState: st, turn, session } = v
  const active = isCallActive(st)
  const paused = st === 'paused'
  const confirming = session.step === 'confirm' && (st === 'confirming' || st === 'listening' || st === 'clarifying' || st === 'speaking')
  const done = st === 'completed'
  const ended = st === 'ended'
  const showInput = v.manualOpen || !v.recognitionSupported
  const stepNo = COLLECT_ORDER.filter((s) => session.completed.includes(s)).length

  const send = (e: FormEvent) => { e.preventDefault(); if (text.trim()) { v.submitText(text); setText('') } }

  return (
    <div className="call-card">
      <div className="row between">
        <span className="proto-tag"><Bot size={14} /> Browser Call Prototype</span>
        <span className="timer" aria-label="Call duration" role="timer">{mmss(v.elapsed)}</span>
      </div>

      <div className="row" style={{ marginTop: 16, gap: 16, flexWrap: 'nowrap' }}>
        <div className={`avatar ${v.micActive || st === 'speaking' ? 'live' : ''}`} aria-hidden="true"><Bot size={44} /></div>
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.4rem', fontWeight: 700 }}>Namma Aroura Assistant</div>
          <div className={`state-pill ${v.micActive ? 'listening' : st}`} role="status" aria-live="polite">
            <span className="dot" /> {STATE_LABEL[st]}{v.micActive && st !== 'listening' ? ' · mic on' : ''}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 14 }}><LanguageSwitch value={session.language} onChange={v.switchLanguage} dark /></div>

      {v.notice && <div style={{ marginTop: 12 }}><Alert kind="info">{v.notice}</Alert></div>}
      {!v.speechSupport.availability.exact && v.speechSupport.ready && v.speechSupport.supported && (
        <div style={{ marginTop: 12 }}>
          <Alert kind="warn">
            {v.speechSupport.availability.fallbackLang
              ? `No ${({ 'mr-IN': 'Marathi', 'hi-IN': 'Hindi', 'en-IN': 'English', 'kn-IN': 'Kannada', 'bn-IN': 'Bengali' } as Record<string, string>)[session.language]} voice found on this device – spoken prompts use a Hindi voice (${v.speechSupport.availability.voiceName}). The question is always shown below.`
              : 'No voice for this language on this device, so prompts are shown as text only. You can still speak, tap an answer or type.'}
          </Alert>
        </div>
      )}

      <div className="progress" aria-label={`${stepNo} of ${COLLECT_ORDER.length} answers collected`}>
        {COLLECT_ORDER.map((s, i) => <span key={s} className={session.completed.includes(s) ? 'done' : i === stepNo && active ? 'now' : ''} />)}
      </div>

      {done && v.result ? <Completed v={v} /> : (
        <>
          <div className="question" aria-live="polite" lang={session.language.slice(0, 2)}>{turn?.say || '…'}</div>
          <div className="heard" aria-live="polite">{v.interim ? <>🎤 {v.interim}</> : v.micActive ? 'Listening… speak now' : <span className="muted" style={{ color: '#b9c4b3' }}>Your spoken answer will appear here.</span>}</div>

          {v.error && <div style={{ marginTop: 10 }}><Alert kind="error">{v.error}</Alert></div>}
          {v.submitError && <div style={{ marginTop: 10 }}><Alert kind="error"><strong>Your request was not saved.</strong> {v.submitError} Your answers are still here – press Confirm again to retry.</Alert></div>}
          {v.callState === 'submitting' && <Alert kind="info"><Busy label="Saving your request…" /></Alert>}

          {turn && turn.choices.length > 0 && active && !paused && (
            <div style={{ marginTop: 14 }}>
              <div className="small" style={{ marginBottom: 6, color: '#cfd8c8' }}>Or tap an answer:</div>
              <div className="chips" role="group" aria-label="Answer choices">
                {turn.choices.map((c) => <button key={c.value} className="chip" onClick={() => v.choose(c.value, c.label)}>{c.label}</button>)}
              </div>
            </div>
          )}

          {confirming && active && !paused && (
            <div className="row" style={{ marginTop: 16 }}>
              <button className="btn amber lg" onClick={v.confirmSubmit}><CheckCircle2 /> Confirm &amp; submit</button>
              <span className="small" style={{ color: '#cfd8c8' }}>or say “हो / yes”. To change something use “Change” on the right.</span>
            </div>
          )}

          {showInput && active && !paused && (
            <form onSubmit={send} className="row" style={{ marginTop: 14, flexWrap: 'nowrap' }}>
              <label className="sr-only" htmlFor="typed">Type your answer</label>
              <input id="typed" type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your answer here…" autoComplete="off" lang={session.language.slice(0, 2)} />
              <button className="btn amber" type="submit" aria-label="Send answer"><Send size={18} /></button>
            </form>
          )}
          {!showInput && active && !paused && <button className="link-btn" style={{ color: '#e8e4d6', marginTop: 8 }} onClick={() => v.setManualOpen(true)}><Keyboard size={14} /> Type instead</button>}

          {ended && (
            <div style={{ marginTop: 14 }}>
              <Alert kind="warn">Call ended. Nothing was submitted. Your answers so far are kept in this browser tab so you can continue.</Alert>
              <div className="row">
                <button className="btn amber" onClick={() => v.begin(session.language, session)}><Play size={18} /> Resume call</button>
                <button className="btn secondary" style={{ color: 'var(--paper)', borderColor: 'var(--paper)' }} onClick={v.startFresh}><RotateCcw size={18} /> Start over</button>
              </div>
            </div>
          )}

          {active && (
            <div className="controls">
              <button className="round-btn" onClick={v.replay} disabled={paused || st === 'submitting'} aria-label="Replay question" title="Replay question"><Volume2 /></button>
              <button className={`mic-btn ${v.micActive ? 'on' : ''}`} onClick={v.micPress} disabled={paused || st === 'submitting' || !v.recognitionSupported}
                aria-label={v.micActive ? 'Stop listening' : 'Start listening'} title={v.recognitionSupported ? (v.micActive ? 'Tap to stop' : 'Tap to speak') : 'Voice recognition not supported in this browser'}>
                {v.micActive ? <MicOff size={40} /> : <Mic size={40} />}
              </button>
              {paused
                ? <button className="round-btn" onClick={v.resume} aria-label="Resume" title="Resume"><Play /></button>
                : <button className="round-btn" onClick={v.pause} disabled={st === 'submitting'} aria-label="Pause" title="Pause"><Pause /></button>}
              <button className="round-btn hangup" onClick={v.hangUp} disabled={st === 'submitting'} aria-label="Hang up" title="Hang up"><PhoneOff size={30} /></button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function Completed({ v }: { v: Voice }) {
  const r = v.result!
  const l = r.language
  return (
    <div className="info-panel" style={{ marginTop: 16 }}>
      <div className="row"><CheckCircle2 color="var(--ok)" size={30} /><h2 style={{ margin: 0 }}>Request submitted</h2></div>
      <p lang={l.slice(0, 2)} style={{ fontSize: '1.1rem', fontWeight: 600 }}>{v.turn?.say}</p>
      <dl className="kv">
        <dt>Request ID</dt><dd className="mono" style={{ wordBreak: 'break-all' }}>{r.id}</dd>
        <dt>Machinery</dt><dd>{machineryLabel(r.machineryType)}</dd>
        <dt>Village</dt><dd>{r.village}</dd>
        <dt>Required date</dt><dd>{formatDate(r.requiredDate)}{r.dateNote === 'within_few_days' ? ' (within a few days)' : ''}</dd>
        <dt>Priority</dt><dd>{urgencyLabel(r.urgency)}</dd>
        <dt>Status</dt><dd><StatusBadge status={r.status} /></dd>
      </dl>
      <p className="small muted">Namma Aroura does not guarantee that a provider will be available.</p>
      <div className="row">
        <Link className="btn" to={`/requests/${r.id}`}>Track this request</Link>
        <Link className="btn secondary" to="/farmer">My requests</Link>
        <button className="btn secondary" onClick={v.startFresh}>New request</button>
      </div>
    </div>
  )
}
