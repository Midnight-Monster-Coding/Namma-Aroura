/**
 * Text-to-speech output. Order of preference for a language L:
 *   1. Gemini TTS (Firebase AI Logic) – only if the registry says Gemini documents L, AI is configured, the farmer
 *      consented, quota is not exhausted and TTS is switched on.
 *   2. Browser speechSynthesis – only with a voice for EXACTLY L.
 *   3. Nothing: the outcome says why, so the UI can keep the question on screen and offer text/buttons or an explicit
 *      choice of another spoken language. We never substitute Hindi or English behind the farmer's back.
 */
import { getLanguage, type LanguageCode } from '../../i18n/languages/registry'
import { AI_CONFIG, aiConfigured } from './aiConfig'
import { AiError, QuotaGate, toAiError, withRetry, withTimeout } from './aiErrors'
import { generateSpeech, type ModelAudioOut } from './geminiClient'
import { sharedQuotaGate } from './interpreter'

export type TtsReason = 'no_consent' | 'ai_off' | 'quota' | 'language_unsupported' | 'no_voice' | 'error' | 'empty'
export type TtsOutcome =
  | { spoken: true; provider: 'gemini' | 'browser'; cached?: boolean }
  | { spoken: false; reason: TtsReason }

export interface BrowserVoice { speak(text: string, language: string): Promise<boolean>; cancelSpeech(): void; canSpeak(language: LanguageCode): boolean }

/** Wrap raw 16-bit PCM in a WAV container so <audio> can play it. */
export function pcmToWav(base64: string, sampleRate = 24000): Uint8Array {
  const pcm = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  const h = new DataView(new ArrayBuffer(44))
  const w = (o: number, s: string) => [...s].forEach((c, i) => h.setUint8(o + i, c.charCodeAt(0)))
  w(0, 'RIFF'); h.setUint32(4, 36 + pcm.length, true); w(8, 'WAVE'); w(12, 'fmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true)
  h.setUint16(22, 1, true); h.setUint32(24, sampleRate, true); h.setUint32(28, sampleRate * 2, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true)
  w(36, 'data'); h.setUint32(40, pcm.length, true)
  const out = new Uint8Array(44 + pcm.length); out.set(new Uint8Array(h.buffer), 0); out.set(pcm, 44)
  return out
}
export function audioBlobFromModel(a: ModelAudioOut): Blob {
  const mime = a.mimeType.toLowerCase()
  if (mime.includes('wav') || mime.includes('mpeg') || mime.includes('mp3') || mime.includes('ogg')) return new Blob([Uint8Array.from(atob(a.base64), (c) => c.charCodeAt(0))], { type: a.mimeType.split(';')[0] })
  const rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000)
  return new Blob([pcmToWav(a.base64, rate) as BlobPart], { type: 'audio/wav' })
}

export const geminiCanSpeak = (l: LanguageCode) => getLanguage(l).tts.gemini.status !== 'unavailable'
export const ttsModelFor = (l: LanguageCode) => (AI_CONFIG.ttsFullOnlyLanguages.includes(l) ? AI_CONFIG.ttsFullModel : AI_CONFIG.ttsModel)

interface Deps {
  generate?: typeof generateSpeech
  gate?: QuotaGate
  play?: (url: string) => Promise<void>
  isConfigured?: () => boolean
  sleepFn?: (ms: number) => Promise<void>
}

export class SpeechOutput {
  private cache = new Map<string, string>() // key -> blob URL (prompts are fixed text, so most plays are cache hits)
  private audio: HTMLAudioElement | null = null
  private abort: AbortController | null = null
  /** set by the UI once the farmer agreed to Gemini processing */
  aiConsent = false
  constructor(private browser: BrowserVoice, private deps: Deps = {}) {}
  private get gate() { return this.deps.gate ?? sharedQuotaGate }

  /** Could this language be spoken right now by any provider? (used to decide what to tell the farmer) */
  canSpeak(l: LanguageCode): { gemini: boolean; browser: boolean } {
    return { gemini: this.geminiReady(l), browser: this.browser.canSpeak(l) }
  }
  private geminiReady(l: LanguageCode) {
    return AI_CONFIG.ttsEnabled && (this.deps.isConfigured ?? aiConfigured)() && this.aiConsent && !this.gate.blocked && geminiCanSpeak(l)
  }

  stop() { this.abort?.abort(); this.abort = null; this.browser.cancelSpeech(); if (this.audio) { this.audio.pause(); this.audio = null } }

  async speak(text: string, lang: LanguageCode): Promise<TtsOutcome> {
    const clean = text.trim().slice(0, AI_CONFIG.maxTtsChars)
    if (!clean) return { spoken: false, reason: 'empty' }
    this.stop()
    let reason: TtsReason = 'no_voice'
    if (this.geminiReady(lang)) {
      try { const cached = await this.speakGemini(clean, lang); return { spoken: true, provider: 'gemini', cached } } catch (e) {
        const err = toAiError(e)
        if (err.kind === 'aborted') return { spoken: false, reason: 'error' }
        if (err.kind === 'quota') this.gate.trip()
        reason = err.kind === 'quota' ? 'quota' : 'error'
      }
    } else if (!(this.deps.isConfigured ?? aiConfigured)() || !AI_CONFIG.ttsEnabled) reason = 'ai_off'
    else if (!this.aiConsent) reason = 'no_consent'
    else if (this.gate.blocked) reason = 'quota'
    else if (!geminiCanSpeak(lang)) reason = 'language_unsupported'

    if (this.browser.canSpeak(lang)) {
      const ok = await this.browser.speak(clean, lang)
      if (ok) return { spoken: true, provider: 'browser' }
    }
    return { spoken: false, reason: reason === 'quota' || reason === 'error' || reason === 'language_unsupported' ? reason : 'no_voice' }
  }

  private async speakGemini(text: string, lang: LanguageCode): Promise<boolean> {
    const model = ttsModelFor(lang)
    const key = `${model}|${AI_CONFIG.ttsVoice}|${lang}|${text}`
    let url = this.cache.get(key)
    const cached = !!url
    if (!url) {
      this.abort = new AbortController()
      const gen = this.deps.generate ?? generateSpeech
      const out = await withRetry(() => withTimeout(gen({ text, model, voice: AI_CONFIG.ttsVoice, languageCode: getLanguage(lang).tts.gemini.locale, signal: this.abort?.signal }), AI_CONFIG.timeoutMs), { retries: 1, baseMs: AI_CONFIG.retryBaseMs, sleepFn: this.deps.sleepFn })
      url = URL.createObjectURL(audioBlobFromModel(out))
      this.cache.set(key, url)
      if (this.cache.size > 40) { const first = this.cache.keys().next().value as string; URL.revokeObjectURL(this.cache.get(first)!); this.cache.delete(first) }
    }
    await (this.deps.play ?? this.playUrl.bind(this))(url)
    return cached
  }

  private playUrl(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const a = new Audio(url); this.audio = a
      a.onended = () => { this.audio = null; resolve() }
      a.onerror = () => { this.audio = null; reject(new AiError('audio_format', 'playback failed')) }
      a.play().catch((e) => { this.audio = null; reject(e) })
    })
  }
}
