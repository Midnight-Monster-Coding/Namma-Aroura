import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Language, ServiceRequest } from '../types/request'
import {
  answer, answerChoice, answerInterpreted, answerUnlisted, answerVillage, aiFieldFor, completionTurn, createSession, currentTurn, editField, noInput, setLanguage, start, toRequestInput,
  type AreaCtx, type Session, type Turn, type VillageContext,
} from '../features/voice/ConversationEngine'
import { transition, isCallActive, type CallEvent, type CallState } from '../features/voice/VoiceRequestMachine'
import { BrowserSpeechAdapter, SpeechError, browserSttLocale, isRecognitionSupported, isSynthesisSupported } from '../features/voice/SpeechController'
import type { FieldKey } from '../features/voice/SpeechParser'
import { getPrompts, promptLang } from '../features/voice/SpeechPrompts'
import { requestService } from '../features/requests/requestService'
import { getVillages } from '../features/location/locationService'
import type { Village } from '../features/location/types'
import { useSpeechSynthesis } from './useSpeechSynthesis'
import { AudioRecorder, isRecorderSupported, pickMimeType } from '../features/ai/audioRecorder'
import { geminiInterpreter, type SpeechInterpreter } from '../features/ai/interpreter'
import { AiError, ERROR_KEY, toAiError, type AiErrorKind } from '../features/ai/aiErrors'
import { SpeechOutput, type TtsReason } from '../features/ai/tts'
import { useI18n } from '../i18n/I18nProvider'
import type { TKey } from '../i18n/i18n'

const STORE_KEY = 'namma-aroura-voice-session-v2'

export interface Message { who: 'agent' | 'farmer'; text: string }
interface Saved { session: Session; turnSay: string; savedAt: number }
export type SttMode = 'gemini' | 'browser' | 'none'
export interface Heard { text: string; needsCheck: boolean; viaAi: boolean }

const readSaved = (): Saved | null => { try { const r = sessionStorage.getItem(STORE_KEY); return r ? (JSON.parse(r) as Saved) : null } catch { return null } }
const writeSaved = (s: Saved | null) => { try { s ? sessionStorage.setItem(STORE_KEY, JSON.stringify(s)) : sessionStorage.removeItem(STORE_KEY) } catch { /* unavailable */ } }
const newId = () => `req-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`
const HARD_AI_STOP: AiErrorKind[] = ['quota', 'unavailable', 'app_check', 'disabled', 'consent']

export function useVoiceConversation(initialLanguage: Language = 'en-IN', deps: { interpreter?: SpeechInterpreter } = {}) {
  const { t } = useI18n()
  const interpreter = deps.interpreter ?? geminiInterpreter
  const adapter = useMemo(() => new BrowserSpeechAdapter(), [])
  const recorder = useMemo(() => new AudioRecorder(), [])
  const speechOut = useMemo(() => new SpeechOutput({
    speak: (text, lang) => adapter.speak(text, lang), cancelSpeech: () => adapter.cancelSpeech(), canSpeak: (l) => adapter.availability(l).exact,
  }), [adapter])

  const [callState, setCallState] = useState<CallState>('idle')
  const [session, setSession] = useState<Session>(() => createSession(initialLanguage))
  const [turn, setTurn] = useState<Turn | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [interim, setInterim] = useState('')
  const [micActive, setMicActive] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [micBlocked, setMicBlocked] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [result, setResult] = useState<ServiceRequest | null>(null)
  const [saved, setSaved] = useState<Saved | null>(() => readSaved())
  const [heard, setHeard] = useState<Heard | null>(null)
  const [voiceIssue, setVoiceIssue] = useState<TtsReason | null>(null)
  const [villages, setVillages] = useState<Village[] | null>(null)
  const [datasetError, setDatasetError] = useState(false)
  const [aiConsent, setAiConsent] = useState(false)
  const [aiStopped, setAiStopped] = useState(false)

  const run = useRef(0)
  const stateRef = useRef<CallState>('idle')
  const sessionRef = useRef(session)
  const villagesRef = useRef<Village[] | null>(null)
  const aiOff = useRef(false)
  /** the farmer's choice on the consent screen: false = "continue without microphone" (no recording of any kind) */
  const micOn = useRef(false)
  const silence = useRef(0)
  const startedAt = useRef<number | null>(null)
  const requestId = useRef<string | null>(null)
  const speechSupport = useSpeechSynthesis(adapter, session.language)
  const recognitionSupported = isRecognitionSupported()

  const go = useCallback((ev: CallEvent) => { const next = transition(stateRef.current, ev); stateRef.current = next; setCallState(next); return next }, [])
  const ctx = (): VillageContext | undefined => (villagesRef.current ? { villages: villagesRef.current } : undefined)

  /** Which speech-to-text path is usable right now for this step. Gemini is never used for the name step. */
  const sttMode = useCallback((s: Session = sessionRef.current): SttMode => {
    if (!micOn.current || s.step === 'farmerName') return 'none'
    if (aiConsent && !aiOff.current && aiFieldFor(s.step) && interpreter.available() && isRecorderSupported() && pickMimeType()) return 'gemini'
    if (recognitionSupported && browserSttLocale(s.language)) return 'browser'
    return 'none'
  }, [aiConsent, interpreter, recognitionSupported])
  const mode = sttMode(session)

  useEffect(() => { speechOut.aiConsent = aiConsent }, [aiConsent, speechOut])
  useEffect(() => {
    if (!isCallActive(callState)) return
    if (startedAt.current === null) startedAt.current = Date.now()
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000)), 500)
    return () => clearInterval(id)
  }, [callState])
  useEffect(() => () => { run.current++; adapter.stop(); speechOut.stop(); recorder.dispose() }, [adapter, speechOut, recorder])
  useEffect(() => { adapter.onInterim = setInterim; return () => { adapter.onInterim = null } }, [adapter])

  const remember = (s: Session, say: string) => { sessionRef.current = s; setSession(s); writeSaved({ session: s, turnSay: say, savedAt: Date.now() }) }
  const aiMessage = (k: AiErrorKind): string => t(ERROR_KEY[k], { language: t('lang.label') })

  /* ---------------- speaking ---------------- */
  const speak = useCallback(async (text: string, lang: Language) => {
    const spokenLang = promptLang(lang)
    const out = await speechOut.speak(text, spokenLang)
    setVoiceIssue(out.spoken ? null : out.reason)
    return out.spoken
  }, [speechOut])

  /* ---------------- browser speech recognition (fallback path) ---------------- */
  const listenBrowser = useCallback(async (id: number) => {
    const loc = browserSttLocale(sessionRef.current.language)
    if (!loc) { setManualOpen(true); return }
    setMicActive(true); setInterim(''); setError(null)
    try {
      const text = await adapter.listen(loc)
      if (id !== run.current) return
      setMicActive(false); setInterim(''); silence.current = 0
      await handleText(text, id, false)
    } catch (e) {
      if (id !== run.current) return
      setMicActive(false); setInterim('')
      const code = e instanceof SpeechError ? e.code : 'unknown'
      if (code === 'aborted') return
      if (code === 'no-speech' || code === 'timeout') {
        silence.current += 1
        const nt = noInput(sessionRef.current)
        remember(nt.session, nt.say); setTurn(nt); setMessages((m) => [...m, { who: 'agent', text: nt.say }])
        if (silence.current >= 2) { setManualOpen(true); go('CLARIFY'); setError(getPrompts(sessionRef.current.language).useButtons); await speak(nt.say, sessionRef.current.language); return }
        await speakAndContinue(nt, id, false); return
      }
      setManualOpen(true); go('ERROR')
      if (code === 'not-allowed') { setMicBlocked(true); setError(t('err.micDenied')) }
      else if (code === 'language-not-supported') setError(t('err.sttLang', { language: sessionRef.current.language }))
      else if (code === 'network') setError(t('err.network'))
      else setError(t('err.transcribe'))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, go, t])

  /* ---------------- Gemini recording path ---------------- */
  const handleAiError = useCallback((e: unknown) => {
    const err = toAiError(e)
    if (err.kind === 'aborted') return
    setProcessing(false); setMicActive(false)
    setError(aiMessage(err.kind)); setManualOpen(true)
    if (err.kind === 'mic_denied') setMicBlocked(true)
    if (HARD_AI_STOP.includes(err.kind)) { aiOff.current = true; setAiStopped(true) }
    go('CLARIFY')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, t])

  const startRecording = useCallback(async () => {
    const id = ++run.current
    adapter.stop(); speechOut.stop(); setError(null); setHeard(null)
    try {
      recorder.onAutoStop = () => { void finishRecording(id) }
      await recorder.start()
      setMicActive(true); go('LISTEN')
    } catch (e) { handleAiError(e) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder, go, handleAiError])

  const finishRecording = useCallback(async (id?: number) => {
    const runId = id ?? run.current
    if (!recorder.active) return
    setMicActive(false); setProcessing(true); go('HEARD')
    try {
      const rec = await recorder.stop()
      if (runId !== run.current) { setProcessing(false); return }
      const s = sessionRef.current
      const field = aiFieldFor(s.step)
      if (!field) throw new AiError('unsupported_language')
      const it = await interpreter.interpret({
        field, language: s.language, question: (currentTurn(s).say || '').slice(0, 300), audio: rec,
        area: s.area ? { state: s.area.stateName, district: s.area.districtName, subDistrict: s.area.subDistrictName } : null,
      })
      if (runId !== run.current) { setProcessing(false); return }
      setProcessing(false); silence.current = 0
      setMessages((m) => [...m, { who: 'farmer', text: it.transcript || '…' }])
      const turn = answerInterpreted(s, it, new Date(), ctx())
      setHeard({ text: it.transcript, needsCheck: !!turn.needsCheck || turn.kind === 'retry', viaAi: true })
      if (turn.kind === 'retry') { setManualOpen(true); if (turn.session.attempts >= 1) setError(t('err.lowConfidence')) }
      await afterAnswer(turn, runId)
    } catch (e) { handleAiError(e) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder, interpreter, go, handleAiError, t])

  const cancelRecording = useCallback(() => { recorder.cancel(); setMicActive(false); setProcessing(false); go('CLARIFY') }, [recorder, go])

  /* ---------------- conversation plumbing ---------------- */
  const speakAndContinue = useCallback(async (t0: Turn, id: number, pushMessage = true) => {
    setTurn(t0)
    if (pushMessage && t0.say) setMessages((m) => [...m, { who: 'agent', text: t0.say }])
    go('SPEAK')
    await speak(t0.say, t0.session.language)
    if (id !== run.current) return
    if (t0.kind === 'complete') return
    if (t0.offerManual) setManualOpen(true)
    if (t0.kind === 'confirm') go('CONFIRM'); else if (t0.kind === 'retry') go('CLARIFY'); else go('LISTEN')
    const m = sttMode(t0.session)
    if (m === 'gemini') return // wait for the farmer to press the microphone: we never record on our own
    if (m === 'browser' && !micBlocked && silence.current < 2) await listenBrowser(id)
    else if (m === 'none') setManualOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, speak, sttMode, micBlocked, listenBrowser])

  async function doSubmit(id: number, s: Session) {
    go('SUBMIT'); setSubmitError(null); setMicActive(false); adapter.stop(); speechOut.stop(); recorder.cancel()
    try {
      requestId.current ??= newId()
      const created = await requestService.createRequest(toRequestInput(s, 'browser_voice'), requestId.current)
      setResult(created); go('SUCCESS'); writeSaved(null); setSaved(null); requestId.current = null // success only after the store confirmed
      const ct = completionTurn(s)
      setTurn(ct); setMessages((m) => [...m, { who: 'agent', text: ct.say }])
      await speak(ct.say, s.language)
    } catch (e) { go('FAIL'); setSubmitError((e as Error).message || t('err.submit')); setManualOpen(true) }
  }

  async function handleText(text: string, id: number, typed = true) {
    setMessages((m) => [...m, { who: 'farmer', text }])
    if (typed) setHeard(null); else setHeard({ text, needsCheck: false, viaAi: false })
    go('HEARD')
    await afterAnswer(answer(sessionRef.current, text, new Date(), ctx()), id)
  }

  async function afterAnswer(t0: Turn, id: number) {
    if (t0.updated.length) requestId.current = null
    remember(t0.session, t0.say)
    if (t0.kind === 'ready') { setTurn(t0); await doSubmit(id, t0.session); return }
    await speakAndContinue(t0, id)
  }

  /* ---------------- public controls ---------------- */
  const openConsent = () => { go('OPEN_CONSENT') }
  const decline = () => { go('DECLINE') }

  const loadVillages = useCallback(async (a: AreaCtx | null) => {
    setDatasetError(false)
    if (!a) { villagesRef.current = null; setVillages(null); return }
    try { const v = await getVillages(a.stateCode, a.districtCode, a.subDistrictCode); villagesRef.current = v; setVillages(v) }
    catch { villagesRef.current = null; setVillages(null); setDatasetError(true) }
  }, [])

  const begin = useCallback(async (language: Language, area: AreaCtx | null, consent: boolean, resume?: Session) => {
    const id = ++run.current
    silence.current = 0; startedAt.current = null; aiOff.current = false; setAiStopped(false); setElapsed(0); setResult(null); setError(null); setSubmitError(null); setHeard(null); setVoiceIssue(null)
    setManualOpen(false); setMessages([]); setAiConsent(consent); micOn.current = consent; speechOut.aiConsent = consent
    await Promise.all([adapter.loadVoices(), loadVillages(resume?.area ?? area)])
    if (stateRef.current !== 'consent') { stateRef.current = 'consent'; setCallState('consent') }
    go('ACCEPT')
    const turn0 = resume ? currentTurn(resume) : start(language, area)
    remember(turn0.session, turn0.say)
    const notes: string[] = []
    if (!consent) notes.push(t('consent.noMic'))
    if (!resume && !isSynthesisSupported() && !consent) notes.push(t('voice.noVoiceNotice', { language }))
    setNotice(notes.length ? notes.join(' ') : null)
    await speakAndContinue(turn0, id)
  }, [adapter, go, loadVillages, speakAndContinue, speechOut, t])

  /** Mic button: Gemini path toggles record/stop; browser path interrupts speech and listens. */
  const micPress = useCallback(async () => {
    const m = sttMode()
    if (m === 'gemini') { if (recorder.active) await finishRecording(); else if (['speaking', 'listening', 'clarifying', 'confirming', 'error'].includes(stateRef.current)) await startRecording(); return }
    if (m === 'browser') {
      if (micActive) { adapter.stopListening(); return }
      if (!['speaking', 'listening', 'clarifying', 'confirming', 'error'].includes(stateRef.current)) return
      const id = ++run.current
      adapter.stop(); speechOut.stop(); setMicBlocked(false); silence.current = 0; go('LISTEN')
      await listenBrowser(id)
    }
  }, [sttMode, recorder, finishRecording, startRecording, micActive, adapter, speechOut, go, listenBrowser])

  const replay = useCallback(async () => {
    if (!turn) return
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false)
    await speakAndContinue(currentTurn(sessionRef.current), id, false)
  }, [adapter, speechOut, recorder, speakAndContinue, turn])

  const pause = useCallback(() => { run.current++; adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false); setProcessing(false); setInterim(''); go('PAUSE') }, [adapter, speechOut, recorder, go])
  const resume = useCallback(async () => { if (stateRef.current !== 'paused') return; const id = ++run.current; go('RESUME'); await speakAndContinue(currentTurn(sessionRef.current), id, false) }, [go, speakAndContinue])
  const hangUp = useCallback(() => {
    if (stateRef.current === 'submitting') return // never abandon an in-flight save
    run.current++; adapter.stop(); speechOut.stop(); recorder.dispose(); setMicActive(false); setProcessing(false); setInterim('')
    if (stateRef.current !== 'completed') { go('HANGUP'); setSaved(readSaved()) }
  }, [adapter, speechOut, recorder, go])

  /** Explicit language change (also how the farmer picks another SPOKEN language when theirs has no voice). */
  const switchLanguage = useCallback(async (language: Language) => {
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false)
    const t0 = setLanguage(sessionRef.current, language)
    remember(t0.session, t0.say)
    if (!['idle', 'consent', 'ended', 'completed'].includes(stateRef.current)) await speakAndContinue(t0, id)
    else setSession(t0.session)
  }, [adapter, speechOut, recorder, speakAndContinue])

  const BLOCKED = ['idle', 'consent', 'ended', 'completed', 'submitting', 'paused']
  const submitText = useCallback(async (text: string) => {
    if (!text.trim() || BLOCKED.includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false)
    await handleText(text, id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder])

  const choose = useCallback(async (value: string, label: string) => {
    if (BLOCKED.includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false); setHeard(null)
    setMessages((m) => [...m, { who: 'farmer', text: label }])
    go('HEARD')
    await afterAnswer(answerChoice(sessionRef.current, value, new Date(), ctx()), id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder, go])

  /** Village picked from the on-screen official list. */
  const pickVillage = useCallback(async (v: Village) => {
    if (BLOCKED.includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false); setHeard(null)
    setMessages((m) => [...m, { who: 'farmer', text: v.name }]); go('HEARD')
    await afterAnswer(answerVillage(sessionRef.current, v), id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder, go])
  const pickUnlisted = useCallback(async (name: string) => {
    if (BLOCKED.includes(stateRef.current) || name.trim().length < 2) return
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false); setHeard(null)
    setMessages((m) => [...m, { who: 'farmer', text: name }]); go('HEARD')
    await afterAnswer(answerUnlisted(sessionRef.current, name), id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder, go])

  const edit = useCallback(async (field: FieldKey) => {
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false); setSubmitError(null); setHeard(null)
    requestId.current = null
    const t0 = editField(sessionRef.current, field)
    remember(t0.session, t0.say)
    if (['confirming', 'clarifying', 'listening', 'error'].includes(stateRef.current)) go('SPEAK')
    await speakAndContinue(t0, id)
  }, [adapter, speechOut, recorder, go, speakAndContinue])

  const confirmSubmit = useCallback(async () => {
    const id = ++run.current
    adapter.stop(); speechOut.stop(); recorder.cancel(); setMicActive(false)
    setMessages((m) => [...m, { who: 'farmer', text: getPrompts(sessionRef.current.language).ack.replace('.', '') }])
    await doSubmit(id, sessionRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, speechOut, recorder])

  const startFresh = useCallback(() => {
    writeSaved(null); setSaved(null); const s = createSession(initialLanguage); setSession(s); sessionRef.current = s
    stateRef.current = 'idle'; setCallState('idle'); setTurn(null); setMessages([]); setResult(null); setElapsed(0); setHeard(null); setVoiceIssue(null); startedAt.current = null
  }, [initialLanguage])

  return {
    callState, session, turn, messages, interim, micActive, processing, notice, error, submitError, manualOpen, setManualOpen, micBlocked,
    elapsed, result, saved, speechSupport, recognitionSupported, heard, setHeard, voiceIssue, villages, datasetError, aiConsent, aiStopped, sttMode: mode, speechOut,
    openConsent, decline, begin, micPress, cancelRecording, replay, pause, resume, hangUp, switchLanguage, submitText, choose, pickVillage, pickUnlisted, edit, confirmSubmit, startFresh,
  }
}
