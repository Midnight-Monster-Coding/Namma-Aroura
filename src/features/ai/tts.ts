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

/** Speaking has its own quota gate: running out of TTS must not switch off Gemini speech recognition. */
const ttsGate = new QuotaGate(() => Date.now(), AI_CONFIG.quotaCooldownMs, 'namma-aroura-gate-tts')

/** Audio of fixed questions is kept on the device, so each one costs free-tier quota only once. */
const STORE = 'namma-aroura-tts-v1'
const storeUrl = (key: string) => `/__tts/${encodeURIComponent(key)}`
async function readStore(key: string): Promise<Blob | null> {
  try { const hit = await (await caches.open(STORE)).match(storeUrl(key)); return hit ? await hit.blob() : null } catch { return null }
}
async function writeStore(key: string, blob: Blob) {
  try { await (await caches.open(STORE)).put(storeUrl(key), new Response(blob)) } catch { /* storage unavailable */ }
}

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
  /** use an installed voice for the language when there is one, to save Gemini quota */
  preferDevice?: boolean
}

export class SpeechOutput {
  private cache = new Map<string, string>() // key -> blob URL (prompts are fixed text, so most plays are cache hits)
  private audio: HTMLAudioElement | null = null
  private abort: AbortController | null = null
  /** set by the UI once the farmer agreed to Gemini processing */
  aiConsent = false
  /** set when the server rejects this app (App Check / key): no more Gemini TTS requests until the next call */
  rejected = false
  constructor(private browser: BrowserVoice, private deps: Deps = {}) {}
  private get gate() { return this.deps.gate ?? ttsGate }

  /** Could this language be spoken right now by any provider? (used to decide what to tell the farmer) */
  canSpeak(l: LanguageCode): { gemini: boolean; browser: boolean } {
    return { gemini: this.geminiReady(l), browser: this.browser.canSpeak(l) }
  }
  private geminiReady(l: LanguageCode) {
    return AI_CONFIG.ttsEnabled && (this.deps.isConfigured ?? aiConfigured)() && this.aiConsent && !this.rejected && !this.gate.blocked && geminiCanSpeak(l)
  }

  stop() { this.abort?.abort(); this.abort = null; this.browser.cancelSpeech(); if (this.audio) { this.audio.pause(); this.audio = null } }

  async speak(text: string, lang: LanguageCode, keep = false): Promise<TtsOutcome> {
    const clean = text.trim().slice(0, AI_CONFIG.maxTtsChars)
    if (!clean) return { spoken: false, reason: 'empty' }
    this.stop()
    let reason: TtsReason = 'no_voice'
    if (this.deps.preferDevice && this.browser.canSpeak(lang) && await this.browser.speak(clean, lang)) return { spoken: true, provider: 'browser' }
    if (this.geminiReady(lang)) {
      try { const cached = await this.speakGemini(clean, lang, keep); return { spoken: true, provider: 'gemini', cached } } catch (e) {
        const err = toAiError(e)
        if (err.kind === 'aborted') return { spoken: false, reason: 'error' }
        if (err.kind === 'quota') this.gate.trip()
        if (err.kind === 'app_check') this.rejected = true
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

  private async speakGemini(text: string, lang: LanguageCode, keep: boolean): Promise<boolean> {
    const model = ttsModelFor(lang)
    const key = `${model}|${AI_CONFIG.ttsVoice}|${lang}|${text}`
    let url = this.cache.get(key)
    let cached = !!url
    if (!url) {
      let blob = keep ? await readStore(key) : null
      cached = !!blob
      if (!blob) {
        this.abort = new AbortController()
        const gen = this.deps.generate ?? generateSpeech
        const request = (m: string) => withRetry(() => withTimeout(gen({ text, model: m, voice: AI_CONFIG.ttsVoice, languageCode: getLanguage(lang).tts.gemini.locale, signal: this.abort?.signal }), AI_CONFIG.timeoutMs), { retries: 1, baseMs: AI_CONFIG.retryBaseMs, sleepFn: this.deps.sleepFn })
        // each model has its own quota: when one is used up, try the other once
        const out = await request(model).catch((e) => {
          if (toAiError(e).kind !== 'quota' || AI_CONFIG.ttsFullOnlyLanguages.includes(lang)) throw e
          return request(model === AI_CONFIG.ttsModel ? AI_CONFIG.ttsFullModel : AI_CONFIG.ttsModel)
        })
        blob = audioBlobFromModel(out)
        if (keep) await writeStore(key, blob)
      }
      url = URL.createObjectURL(blob)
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
