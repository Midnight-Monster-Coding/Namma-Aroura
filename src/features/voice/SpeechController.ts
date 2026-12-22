/**
 * Speech I/O abstraction. The conversation engine never touches browser APIs; it only sees text.
 * Today: BrowserSpeechAdapter (Web Speech API). Later: a telephony adapter (webhook audio -> STT/TTS)
 * can implement the same interface and reuse the same ConversationEngine unchanged.
 */
import type { Language } from '../../types/request'
import { getLanguage } from '../../i18n/languages/registry'

/** Locale string the browser expects for a language (e.g. Nepali = ne-NP). Falls back to the registry id. */
export const browserTtsLocale = (l: Language): string => getLanguage(l).tts.browser.locale ?? l
export const browserSttLocale = (l: Language): string | null => { const c = getLanguage(l).stt.browser; return c.status === 'unavailable' ? null : c.locale ?? l }

export interface SpeechAdapter {
  speak(text: string, language: string): Promise<boolean>
  listen(language: string): Promise<string>
  stop(): void
}

export type SpeechErrorCode =
  | 'not-supported' | 'not-allowed' | 'no-speech' | 'network' | 'language-not-supported' | 'aborted' | 'timeout' | 'unknown'

export class SpeechError extends Error {
  constructor(public code: SpeechErrorCode, message?: string) { super(message ?? code) }
}

/** Minimal typings for the (still prefixed) Web Speech API. */
interface RecResult { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { resultIndex: number; results: ArrayLike<RecResult> }
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number
  onresult: ((e: RecEvent) => void) | null; onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null; onspeechstart: (() => void) | null; onstart: (() => void) | null
  start(): void; stop(): void; abort(): void
}
type RecCtor = new () => Recognition

const getRecCtor = (): RecCtor | null =>
  typeof window === 'undefined' ? null : ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null)

export const isRecognitionSupported = () => !!getRecCtor()
export const isSynthesisSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'

const prefix = (l: string) => l.toLowerCase().replace('_', '-').split('-')[0]

/** `exact` = a voice for exactly this language exists on the device. There is no cross-language fallback any more. */
export interface VoiceAvailability { exact: boolean; voiceName: string | null }

export class BrowserSpeechAdapter implements SpeechAdapter {
  voices: SpeechSynthesisVoice[] = []
  /** called with interim (not yet final) text while the farmer is speaking */
  onInterim: ((t: string) => void) | null = null
  /** other guesses for the last utterance, best first */
  alternatives: string[] = []
  /** fires when the recogniser is really open, so the UI never says "listening" too early */
  onListening: (() => void) | null = null
  private rec: Recognition | null = null
  private recReject: ((e: SpeechError) => void) | null = null
  private speakResolve: (() => void) | null = null

  /** Voices load asynchronously in Chrome – wait for `voiceschanged` (with a safety timeout). */
  loadVoices(): Promise<SpeechSynthesisVoice[]> {
    if (!isSynthesisSupported()) return Promise.resolve([])
    const synth = window.speechSynthesis
    const read = () => (this.voices = synth.getVoices())
    if (read().length) return Promise.resolve(this.voices)
    return new Promise((resolve) => {
      let done = false
      const finish = () => { if (done) return; done = true; synth.removeEventListener('voiceschanged', finish); resolve(read()) }
      synth.addEventListener('voiceschanged', finish)
      setTimeout(finish, 1500)
    })
  }

  voiceFor(lang: string): SpeechSynthesisVoice | null {
    const norm = (l: string) => l.toLowerCase().replace('_', '-')
    return this.voices.find((v) => norm(v.lang) === norm(lang)) ?? this.voices.find((v) => prefix(v.lang) === prefix(lang)) ?? null
  }

  /** Exact-language voices only. A Marathi question is never silently read by a Hindi voice. */
  availability(lang: Language): VoiceAvailability {
    const exact = this.voiceFor(browserTtsLocale(lang))
    return exact ? { exact: true, voiceName: exact.name } : { exact: false, voiceName: null }
  }

  /** Speaks only if a voice for this exact language exists. Resolves true when it actually spoke. */
  speak(text: string, language: string): Promise<boolean> {
    this.cancelSpeech()
    if (!isSynthesisSupported() || !text.trim()) return Promise.resolve(false)
    const voice = this.voiceFor(browserTtsLocale(language as Language))
    if (!voice) return Promise.resolve(false) // no voice for this language: the caller shows the text and offers alternatives
    return new Promise<boolean>((resolve) => {
      const u = new SpeechSynthesisUtterance(text)
      u.voice = voice; u.lang = voice.lang; u.rate = 0.9; u.pitch = 1
      let finished = false
      const done = () => { if (finished) return; finished = true; clearTimeout(guard); this.speakResolve = null; resolve(true) }
      this.speakResolve = done
      u.onend = done; u.onerror = done
      // Chrome sometimes never fires onend for long utterances: watchdog based on text length.
      const guard = setTimeout(() => { window.speechSynthesis.cancel(); done() }, Math.max(5000, text.length * 140))
      window.speechSynthesis.speak(u)
    })
  }

  cancelSpeech() {
    if (isSynthesisSupported()) window.speechSynthesis.cancel()
    this.speakResolve?.()
  }

  listen(language: string, timeoutMs = 12000): Promise<string> {
    const Ctor = getRecCtor()
    if (!Ctor) return Promise.reject(new SpeechError('not-supported'))
    this.abortListening()
    return new Promise<string>((resolve, reject) => {
      const rec = new Ctor()
      this.rec = rec
      rec.lang = language; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 3
      rec.onstart = () => this.onListening?.()
      this.alternatives = []
      let lastInterim = ''
      let finalText = ''
      let heard = false
      let settled = false
      let error: SpeechError | null = null
      const settle = (fn: () => void) => { if (settled) return; settled = true; clearTimeout(t); this.rec = null; this.recReject = null; fn() }
      this.recReject = (e) => settle(() => reject(e))
      const t = setTimeout(() => { if (!heard) { error = new SpeechError('timeout'); try { rec.abort() } catch { /* */ } } }, timeoutMs)
      rec.onspeechstart = () => { heard = true }
      rec.onresult = (e) => {
        let interim = ''
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]
          if (r.isFinal) {
            finalText += r[0].transcript + ' '
            const many = r as unknown as ArrayLike<{ transcript: string }>
            for (let k = 1; k < (many.length || 0); k++) this.alternatives.push(many[k].transcript.trim())
          } else interim += r[0].transcript
        }
        lastInterim = interim
        heard = true
        this.onInterim?.((finalText + interim).trim())
      }
      rec.onerror = (e) => {
        const map: Record<string, SpeechErrorCode> = { 'no-speech': 'no-speech', 'not-allowed': 'not-allowed', 'service-not-allowed': 'not-allowed', network: 'network', 'language-not-supported': 'language-not-supported', aborted: 'aborted', 'audio-capture': 'not-allowed' }
        error = new SpeechError(map[e.error] ?? 'unknown', e.error)
      }
      rec.onend = () => settle(() => {
        // some phones end without ever marking the words "final": keep what was heard
        const text = (finalText + lastInterim).trim()
        if (text) resolve(text)
        else reject(error ?? new SpeechError('no-speech'))
      })
      try { rec.start() } catch (e) { settle(() => reject(new SpeechError('unknown', (e as Error).message))) }
    })
  }

  /** Stop listening but still deliver what was heard so far. */
  stopListening() { try { this.rec?.stop() } catch { /* */ } }
  abortListening() {
    const r = this.rec
    if (!r) return
    this.recReject?.(new SpeechError('aborted'))
    try { r.abort() } catch { /* */ }
  }
  stop() { this.cancelSpeech(); this.abortListening() }
}
