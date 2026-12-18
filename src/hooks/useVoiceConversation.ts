import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Language, ServiceRequest } from '../types/request'
import {
  answer, answerChoice, completionTurn, createSession, currentTurn, editField, noInput, setLanguage, start, toRequestInput,
  type Session, type Turn,
} from '../features/voice/ConversationEngine'
import { transition, isCallActive, type CallEvent, type CallState } from '../features/voice/VoiceRequestMachine'
import { BrowserSpeechAdapter, SpeechError, isRecognitionSupported, isSynthesisSupported } from '../features/voice/SpeechController'
import type { FieldKey } from '../features/voice/SpeechParser'
import { PROMPTS } from '../features/voice/SpeechPrompts'
import { requestService } from '../features/requests/requestService'
import { useSpeechSynthesis } from './useSpeechSynthesis'

const STORE_KEY = 'namma-aroura-voice-session-v1'

export interface Message { who: 'agent' | 'farmer'; text: string }
interface Saved { session: Session; turnSay: string; savedAt: number }

const readSaved = (): Saved | null => {
  try { const r = sessionStorage.getItem(STORE_KEY); return r ? (JSON.parse(r) as Saved) : null } catch { return null }
}
const writeSaved = (s: Saved | null) => {
  try { s ? sessionStorage.setItem(STORE_KEY, JSON.stringify(s)) : sessionStorage.removeItem(STORE_KEY) } catch { /* unavailable */ }
}
const newId = () => `req-${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)}`

export function useVoiceConversation(initialLanguage: Language = 'mr-IN') {
  const adapter = useMemo(() => new BrowserSpeechAdapter(), [])
  const [callState, setCallState] = useState<CallState>('idle')
  const [session, setSession] = useState<Session>(() => createSession(initialLanguage))
  const [turn, setTurn] = useState<Turn | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [interim, setInterim] = useState('')
  const [micActive, setMicActive] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [micBlocked, setMicBlocked] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [result, setResult] = useState<ServiceRequest | null>(null)
  const [saved, setSaved] = useState<Saved | null>(() => readSaved())

  const run = useRef(0)
  const stateRef = useRef<CallState>('idle')
  const sessionRef = useRef(session)
  const silence = useRef(0)
  const startedAt = useRef<number | null>(null)
  const requestId = useRef<string | null>(null)
  const speechSupport = useSpeechSynthesis(adapter, session.language)
  const recognitionSupported = isRecognitionSupported()

  const go = useCallback((ev: CallEvent) => {
    const next = transition(stateRef.current, ev)
    stateRef.current = next
    setCallState(next)
    return next
  }, [])

  /* ---- call timer (stops on hang-up / completion) ---- */
  useEffect(() => {
    if (!isCallActive(callState)) return
    if (startedAt.current === null) startedAt.current = Date.now()
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - (startedAt.current ?? Date.now())) / 1000)), 500)
    return () => clearInterval(id)
  }, [callState])

  useEffect(() => () => { run.current++; adapter.stop() }, [adapter])

  useEffect(() => { adapter.onInterim = setInterim; return () => { adapter.onInterim = null } }, [adapter])

  const remember = (s: Session, say: string) => { sessionRef.current = s; setSession(s); writeSaved({ session: s, turnSay: say, savedAt: Date.now() }) }

  /* ---- listening ---- */
  const listenOnce = useCallback(async (id: number) => {
    setMicActive(true); setInterim(''); setError(null)
    try {
      const text = await adapter.listen(sessionRef.current.language)
      if (id !== run.current) return
      setMicActive(false); setInterim('')
      silence.current = 0
      await handleText(text, id)
    } catch (e) {
      if (id !== run.current) return
      setMicActive(false); setInterim('')
      const code = e instanceof SpeechError ? e.code : 'unknown'
      if (code === 'aborted') return
      if (code === 'no-speech' || code === 'timeout') {
        silence.current += 1
        const t = noInput(sessionRef.current)
        remember(t.session, t.say)
        setTurn(t); setMessages((m) => [...m, { who: 'agent', text: t.say }])
        if (silence.current >= 2) { // stop the auto-listen loop: farmer can tap the mic or type
          setManualOpen(true); go('CLARIFY'); setError(PROMPTS[sessionRef.current.language].useButtons)
          await adapter.speak(t.say, sessionRef.current.language)
          return
        }
        await speakAndContinue(t, id, false)
        return
      }
      setManualOpen(true)
      go('ERROR')
      if (code === 'not-allowed') { setMicBlocked(true); setError('Microphone access is blocked. Allow the microphone in your browser, or use the buttons / typing below.') }
      else if (code === 'language-not-supported') setError('This browser cannot recognise this language by voice. Use the buttons or type, or try Chrome/Edge.')
      else if (code === 'network') setError('Speech recognition needs an internet connection in this browser. Use the buttons or type your answer.')
      else if (code === 'not-supported') setError('This browser does not support voice recognition. Use the buttons or type your answer.')
      else setError('Speech recognition failed. Use the buttons or type your answer.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, go])

  const speakAndContinue = useCallback(async (t: Turn, id: number, pushMessage = true) => {
    setTurn(t)
    if (pushMessage && t.say) setMessages((m) => [...m, { who: 'agent', text: t.say }])
    go('SPEAK')
    await adapter.speak(t.say, t.session.language)
    if (id !== run.current) return
    if (t.kind === 'complete') return
    if (t.offerManual) setManualOpen(true)
    if (t.kind === 'confirm') go('CONFIRM'); else if (t.kind === 'retry') go('CLARIFY'); else go('LISTEN')
    if (recognitionSupported && !micBlocked && silence.current < 2) await listenOnce(id)
    else if (!recognitionSupported) setManualOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, go, listenOnce, recognitionSupported, micBlocked])

  async function doSubmit(id: number, s: Session) {
    go('SUBMIT'); setSubmitError(null); setMicActive(false); adapter.stop()
    try {
      requestId.current ??= newId()
      const created = await requestService.createRequest(toRequestInput(s, 'browser_voice'), requestId.current)
      // success is only shown after the store has confirmed the write
      setResult(created); go('SUCCESS'); writeSaved(null); setSaved(null); requestId.current = null
      const t = completionTurn(s)
      setTurn(t); setMessages((m) => [...m, { who: 'agent', text: t.say }])
      await adapter.speak(t.say, s.language)
    } catch (e) {
      go('FAIL')
      setSubmitError((e as Error).message || 'Could not save the request')
      setManualOpen(true)
    }
  }

  async function handleText(text: string, id: number) {
    setMessages((m) => [...m, { who: 'farmer', text }])
    go('HEARD')
    const t = answer(sessionRef.current, text)
    await afterAnswer(t, id)
  }

  async function afterAnswer(t: Turn, id: number) {
    if (t.updated.length) requestId.current = null
    remember(t.session, t.say)
    if (t.kind === 'ready') { setTurn(t); await doSubmit(id, t.session); return }
    await speakAndContinue(t, id)
  }

  /* ---- public controls ---- */
  const openConsent = () => { go('OPEN_CONSENT') }
  const decline = () => { go('DECLINE') }

  const begin = useCallback(async (language: Language, resume?: Session) => {
    const id = ++run.current
    silence.current = 0; startedAt.current = null; setElapsed(0); setResult(null); setError(null); setSubmitError(null)
    setManualOpen(false); setMessages([])
    await adapter.loadVoices()
    if (stateRef.current !== 'consent') { stateRef.current = 'consent'; setCallState('consent') }
    go('ACCEPT')
    const t = resume ? currentTurn(resume) : start(language)
    remember(t.session, t.say)
    if (!recognitionSupported) setNotice('Voice recognition is not supported in this browser (use Chrome or Edge). You can still follow the spoken prompts and answer with the buttons or by typing.')
    else if (!isSynthesisSupported()) setNotice('This browser cannot speak prompts. Read the question on screen and answer by voice, buttons or typing.')
    await speakAndContinue(t, id)
  }, [adapter, go, recognitionSupported, speakAndContinue])

  /** Mic button: interrupts speech, or stops listening and submits what was heard so far. */
  const micPress = useCallback(async () => {
    if (micActive) { adapter.stopListening(); return }
    if (!['speaking', 'listening', 'clarifying', 'confirming', 'error'].includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); setMicBlocked(false); silence.current = 0
    go(stateRef.current === 'speaking' ? 'LISTEN' : 'LISTEN')
    await listenOnce(id)
  }, [adapter, go, listenOnce, micActive])

  const replay = useCallback(async () => {
    if (!turn) return
    const id = ++run.current
    adapter.stop(); setMicActive(false)
    const t = currentTurn(sessionRef.current)
    await speakAndContinue(t, id, false)
  }, [adapter, speakAndContinue, turn])

  const pause = useCallback(() => {
    run.current++; adapter.stop(); setMicActive(false); setInterim(''); go('PAUSE')
  }, [adapter, go])

  const resume = useCallback(async () => {
    if (stateRef.current !== 'paused') return
    const id = ++run.current
    go('RESUME')
    await speakAndContinue(currentTurn(sessionRef.current), id, false)
  }, [go, speakAndContinue])

  const hangUp = useCallback(() => {
    if (stateRef.current === 'submitting') return // never abandon an in-flight save
    run.current++; adapter.stop(); setMicActive(false); setInterim('')
    if (stateRef.current !== 'completed') { go('HANGUP'); setSaved(readSaved()) }
  }, [adapter, go])

  const switchLanguage = useCallback(async (language: Language) => {
    const id = ++run.current
    adapter.stop(); setMicActive(false)
    const t = setLanguage(sessionRef.current, language)
    remember(t.session, t.say)
    if (!['idle', 'consent', 'ended', 'completed'].includes(stateRef.current)) await speakAndContinue(t, id)
    else setSession(t.session)
  }, [adapter, speakAndContinue])

  /** typed text or a tapped choice – exactly the same engine path as speech */
  const submitText = useCallback(async (text: string) => {
    if (!text.trim() || ['idle', 'consent', 'ended', 'completed', 'submitting', 'paused'].includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); setMicActive(false)
    await handleText(text, id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter])

  const choose = useCallback(async (value: string, label: string) => {
    if (['idle', 'consent', 'ended', 'completed', 'submitting', 'paused'].includes(stateRef.current)) return
    const id = ++run.current
    adapter.stop(); setMicActive(false)
    setMessages((m) => [...m, { who: 'farmer', text: label }])
    go('HEARD')
    await afterAnswer(answerChoice(sessionRef.current, value), id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter, go])

  const edit = useCallback(async (field: FieldKey) => {
    const id = ++run.current
    adapter.stop(); setMicActive(false); setSubmitError(null)
    requestId.current = null
    const t = editField(sessionRef.current, field)
    remember(t.session, t.say)
    if (stateRef.current === 'confirming' || stateRef.current === 'clarifying' || stateRef.current === 'listening' || stateRef.current === 'error') go('SPEAK')
    await speakAndContinue(t, id)
  }, [adapter, go, speakAndContinue])

  const confirmSubmit = useCallback(async () => {
    const id = ++run.current
    adapter.stop(); setMicActive(false)
    setMessages((m) => [...m, { who: 'farmer', text: PROMPTS[sessionRef.current.language].ack.replace('.', '') }])
    await doSubmit(id, sessionRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter])

  const startFresh = useCallback(() => { writeSaved(null); setSaved(null); setSession(createSession(initialLanguage)); sessionRef.current = createSession(initialLanguage); stateRef.current = 'idle'; setCallState('idle'); setTurn(null); setMessages([]); setResult(null); setElapsed(0); startedAt.current = null }, [initialLanguage])

  return {
    callState, session, turn, messages, interim, micActive, notice, error, submitError, manualOpen, setManualOpen, micBlocked,
    elapsed, result, saved, speechSupport, recognitionSupported,
    openConsent, decline, begin, micPress, replay, pause, resume, hangUp, switchLanguage, submitText, choose, edit, confirmSubmit, startFresh,
  }
}
