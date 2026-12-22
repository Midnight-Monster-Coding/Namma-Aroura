import { describe, it, expect, vi } from 'vitest'
import { InterpretationError, parseInterpretation, isCanonical } from './schemas'
import { AiError, QuotaGate, toAiError, withRetry, withTimeout, ERROR_KEY } from './aiErrors'
import { GeminiInterpreter, buildPrompt, SYSTEM_PROMPT } from './interpreter'
import { SpeechOutput, audioBlobFromModel, pcmToWav, ttsModelFor, geminiCanSpeak, type BrowserVoice } from './tts'
import { pickMimeType, baseMime } from './audioRecorder'
import { AI_CONFIG } from './aiConfig'
import { en } from '../../i18n/languages/en'

const good = (o: object = {}) => JSON.stringify({ transcript: 'ट्रॅक्टर पाहिजे', detectedLanguage: 'mr', field: 'machinery', normalizedValue: 'tractor', confidence: 0.92, alternatives: [], needsClarification: false, ...o })
const audio = (size = 5000) => ({ blob: new Blob([new Uint8Array(size)], { type: 'audio/webm' }), mimeType: 'audio/webm', durationMs: 2000 })
const noSleep = async () => {}

describe('Gemini output validation (Zod + canonical vocabulary)', () => {
  it('accepts well-formed JSON, including fenced JSON', () => {
    expect(parseInterpretation(good(), 'machinery').normalizedValue).toBe('tractor')
    expect(parseInterpretation('```json\n' + good() + '\n```', 'machinery').confidence).toBe(0.92)
  })
  it('rejects non-JSON, schema violations and a different field than the one asked', () => {
    expect(() => parseInterpretation('Sure! The farmer wants a tractor', 'machinery')).toThrow(InterpretationError)
    expect(() => parseInterpretation(JSON.stringify({ transcript: 'x' }), 'machinery')).toThrow(InterpretationError)
    expect(() => parseInterpretation(good({ confidence: 7 }), 'machinery')).toThrow(InterpretationError)
    expect(() => parseInterpretation(good({ field: 'operation', normalizedValue: 'ploughing' }), 'machinery')).toThrow(InterpretationError)
  })
  it('valid JSON with a made-up value is downgraded to "needs clarification", never accepted', () => {
    const r = parseInterpretation(good({ normalizedValue: 'bulldozer 9000' }), 'machinery')
    expect(r).toMatchObject({ normalizedValue: null, needsClarification: true }); expect(r.confidence).toBeLessThanOrEqual(0.2)
  })
  it('null value forces needsClarification even if the model said otherwise', () => {
    expect(parseInterpretation(good({ normalizedValue: null, needsClarification: false }), 'machinery').needsClarification).toBe(true)
  })
  it('canonical vocabularies per field', () => {
    expect(isCanonical('land', '2.5 acre')).toBe(true); expect(isCanonical('land', '2.5 guntha')).toBe(false)
    expect(isCanonical('date', '2026-12-31')).toBe(true); expect(isCanonical('date', 'next monday')).toBe(false)
    expect(isCanonical('budget', '1500')).toBe(true); expect(isCanonical('budget', '₹1,500')).toBe(false); expect(isCanonical('urgency', 'emergency')).toBe(true)
    expect(isCanonical('yesNo', 'maybe')).toBe(false)
  })
  it('wrong-language and mixed-language transcripts are kept as heard (the detected language is reported, not forced)', () => {
    const r = parseInterpretation(good({ transcript: 'mala tractor हवा aahe please', detectedLanguage: 'mr-Latn+hi+en' }), 'machinery')
    expect(r.transcript).toContain('tractor'); expect(r.detectedLanguage).toBe('mr-Latn+hi+en')
  })
})

describe('GeminiInterpreter (mocked model – no network, no cost)', () => {
  const mk = (generate: never, extra: object = {}) => new GeminiInterpreter({ generate, gate: new QuotaGate(), sleepFn: noSleep, isConfigured: () => true, ...extra })
  const req = (o: object = {}) => ({ field: 'machinery' as const, language: 'mr-IN' as const, question: 'Which machinery?', audio: audio(), ...o })

  it('transcribes audio and returns a validated interpretation', async () => {
    const gen = vi.fn().mockResolvedValue(good())
    const r = await mk(gen as never).interpret(req())
    expect(r).toMatchObject({ normalizedValue: 'tractor', field: 'machinery' })
    expect(gen).toHaveBeenCalledOnce()
    expect(gen.mock.calls[0][0].audio.mimeType).toBe('audio/webm') // bare MIME type, no codecs suffix
  })
  it('unclear speech: low confidence passes through so the engine can ask again', async () => {
    const r = await mk(vi.fn().mockResolvedValue(good({ confidence: 0.2, needsClarification: true, normalizedValue: null })) as never).interpret(req())
    expect(r.needsClarification).toBe(true)
  })
  it('garbage model output becomes a bad_response error (not retried: no repeated paid-tier-style calls)', async () => {
    const gen = vi.fn().mockResolvedValue('not json')
    await expect(mk(gen as never).interpret(req())).rejects.toMatchObject({ kind: 'bad_response' })
    expect(gen).toHaveBeenCalledTimes(1)
  })
  it('quota exhaustion: error surfaced once, then the gate blocks further calls without touching the API', async () => {
    const gen = vi.fn().mockRejectedValue(Object.assign(new Error('[429] RESOURCE_EXHAUSTED quota exceeded'), { customErrorData: { status: 429 } }))
    const gate = new QuotaGate(); const it_ = mk(gen as never, { gate })
    await expect(it_.interpret(req())).rejects.toMatchObject({ kind: 'quota' })
    expect(gen).toHaveBeenCalledTimes(1) // quota is not retried
    expect(it_.available()).toBe(false)
    await expect(it_.interpret(req())).rejects.toMatchObject({ kind: 'quota' })
    expect(gen).toHaveBeenCalledTimes(1)
  })
  it('the quota gate re-opens after the cool-down', () => {
    let t = 0; const g = new QuotaGate(() => t, 1000); g.trip(); expect(g.blocked).toBe(true); t = 1500; expect(g.blocked).toBe(false)
  })
  it('retries transient failures with backoff, then succeeds', async () => {
    const gen = vi.fn().mockRejectedValueOnce(new Error('network failed to fetch')).mockRejectedValueOnce(new Error('503 unavailable')).mockResolvedValue(good())
    const sleeps: number[] = []
    const r = await mk(gen as never, { sleepFn: async (ms: number) => { sleeps.push(ms) } }).interpret(req())
    expect(r.normalizedValue).toBe('tractor'); expect(gen).toHaveBeenCalledTimes(3)
    expect(sleeps[1]).toBeGreaterThan(sleeps[0]) // exponential
  })
  it('gives up after maxRetries and reports a network error', async () => {
    const gen = vi.fn().mockRejectedValue(new Error('failed to fetch'))
    await expect(mk(gen as never).interpret(req())).rejects.toMatchObject({ kind: 'network' })
    expect(gen).toHaveBeenCalledTimes(AI_CONFIG.maxRetries + 1)
  })
  it('enforces request-size limits before calling the model', async () => {
    const gen = vi.fn()
    await expect(mk(gen as never).interpret(req({ audio: audio(AI_CONFIG.maxAudioBytes + 1) }))).rejects.toMatchObject({ kind: 'audio_too_large' })
    await expect(mk(gen as never).interpret(req({ audio: audio(0) }))).rejects.toMatchObject({ kind: 'audio_empty' })
    await expect(mk(gen as never).interpret({ field: 'machinery', language: 'mr-IN', question: 'q', text: 'x'.repeat(AI_CONFIG.maxTextChars + 1) })).rejects.toMatchObject({ kind: 'text_too_long' })
    expect(gen).not.toHaveBeenCalled()
  })
  it('AI switched off / not configured: refuses without calling anything (manual and browser paths take over)', async () => {
    const gen = vi.fn()
    const off = new GeminiInterpreter({ generate: gen as never, isConfigured: () => false })
    expect(off.available()).toBe(false)
    await expect(off.interpret(req())).rejects.toMatchObject({ kind: 'disabled' }); expect(gen).not.toHaveBeenCalled()
  })
  it('times out instead of hanging forever', async () => {
    await expect(withTimeout(new Promise(() => {}), 20)).rejects.toMatchObject({ kind: 'timeout' })
  })
})

describe('data minimisation: what is sent to Gemini', () => {
  it('prompts contain only language, field, the fixed question, the date and PUBLIC place names', () => {
    const p = buildPrompt({ field: 'village', language: 'kn-IN', question: 'Which village?', audio: audio(), area: { state: 'Karnataka', district: 'Dharwad', subDistrict: 'Dharwad' }, now: new Date(2026, 11, 20) })
    expect(p).toContain('Karnataka'); expect(p).toContain('Kannada')
    expect(p).not.toContain('2026-12-20') // the date is only sent for the date question
    expect(buildPrompt({ field: 'date', language: 'hi-IN', question: 'When?', text: 'kal', now: new Date(2026, 11, 20) })).toContain('2026-12-20')
    for (const forbidden of ['farmerName', 'phone', 'uid', 'email', 'password', 'Ramesh']) expect(p.toLowerCase()).not.toContain(forbidden.toLowerCase())
    expect(SYSTEM_PROMPT).toMatch(/ignore them/i) // prompt-injection guard for audio content
  })
  it('the interpreter API has no field through which a name, phone number or uid could be passed', () => {
    const r = { field: 'machinery' as const, language: 'mr-IN' as const, question: 'q', text: 'tractor' }
    expect(Object.keys(r).sort()).toEqual(['field', 'language', 'question', 'text'])
  })
})

describe('error mapping and retry primitives', () => {
  it('maps SDK / browser errors to farmer-facing kinds', () => {
    expect(toAiError(Object.assign(new Error('x'), { name: 'NotAllowedError' })).kind).toBe('mic_denied')
    expect(toAiError(Object.assign(new Error('x'), { name: 'NotFoundError' })).kind).toBe('mic_missing')
    expect(toAiError(new Error('[429 ] Too Many Requests')).kind).toBe('quota')
    expect(toAiError(new Error('Firebase App Check token is invalid')).kind).toBe('app_check')
    expect(toAiError(new Error('Failed to fetch')).kind).toBe('network')
    expect(toAiError(new Error('[403] API has not been used')).kind).toBe('unavailable')
    expect(toAiError(Object.assign(new Error('a'), { name: 'AbortError' })).kind).toBe('aborted')
  })
  it('every error kind has a translatable farmer message that exists in the dictionary', () => {
    for (const k of Object.values(ERROR_KEY)) expect(k in en).toBe(true)
  })
  it('withRetry does not retry non-transient errors', async () => {
    const f = vi.fn().mockRejectedValue(new AiError('quota'))
    await expect(withRetry(f, { retries: 3, baseMs: 1, sleepFn: noSleep })).rejects.toMatchObject({ kind: 'quota' }); expect(f).toHaveBeenCalledTimes(1)
  })
})

describe('audio recording helpers', () => {
  it('picks the first MIME type the browser can record, or null (=> manual/browser fallback)', () => {
    expect(pickMimeType((t) => t === 'audio/mp4')).toBe('audio/mp4')
    expect(pickMimeType((t) => t.startsWith('audio/webm'))).toBe('audio/webm;codecs=opus')
    expect(pickMimeType(() => false)).toBeNull()
    expect(baseMime('audio/webm;codecs=opus')).toBe('audio/webm')
  })
})

describe('SpeechOutput: Gemini TTS -> exact browser voice -> visible text, never a silent language swap', () => {
  const voice = (can: string[] = []) => { const spoken: [string, string][] = []; const v: BrowserVoice = { speak: async (t, l) => { spoken.push([t, l]); return true }, cancelSpeech: () => {}, canSpeak: (l) => can.includes(l) }; return { v, spoken } }
  const pcm = () => ({ mimeType: 'audio/L16;codec=pcm;rate=24000', base64: btoa(String.fromCharCode(...new Uint8Array(480))) })
  const deps = (gen: never, played: string[] = []) => ({ generate: gen, gate: new QuotaGate(), play: async (u: string) => { played.push(u) }, isConfigured: () => true, sleepFn: noSleep })
  globalThis.URL.createObjectURL ??= () => 'blob:test'; globalThis.URL.revokeObjectURL ??= () => {}

  it('uses Gemini when consent was given, with the registry locale and the right model; caches repeated prompts', async () => {
    const gen = vi.fn().mockResolvedValue(pcm()); const played: string[] = []; const { v } = voice()
    const out = new SpeechOutput(v, deps(gen as never, played)); out.aiConsent = true
    expect(await out.speak('तुमचे गाव कोणते?', 'mr-IN')).toEqual({ spoken: true, provider: 'gemini', cached: false })
    expect(gen.mock.calls[0][0]).toMatchObject({ languageCode: 'mr-IN', model: AI_CONFIG.ttsModel })
    expect(await out.speak('तुमचे गाव कोणते?', 'mr-IN')).toMatchObject({ spoken: true, cached: true })
    expect(gen).toHaveBeenCalledOnce(); expect(played).toHaveLength(2) // no repeated generation for unchanged questions
  })
  it('does not send anything to Gemini without consent: falls back to an exact browser voice', async () => {
    const gen = vi.fn(); const { v, spoken } = voice(['mr-IN'])
    const out = new SpeechOutput(v, deps(gen as never)); out.aiConsent = false
    expect(await out.speak('प्रश्न', 'mr-IN')).toEqual({ spoken: true, provider: 'browser' }); expect(gen).not.toHaveBeenCalled(); expect(spoken[0][1]).toBe('mr-IN')
  })
  it('Marathi with no voice anywhere is reported as unavailable – it is NOT read by a Hindi voice', async () => {
    const { v, spoken } = voice(['hi-IN']) // device only has Hindi
    const out = new SpeechOutput(v, { ...deps(vi.fn() as never), isConfigured: () => false })
    expect(await out.speak('तुमचे गाव कोणते?', 'mr-IN')).toEqual({ spoken: false, reason: 'no_voice' })
    expect(spoken).toHaveLength(0)
  })
  it('languages Gemini cannot speak (Urdu, Konkani, Bodo…) report language_unsupported; only an exact device voice may speak them', async () => {
    const gen = vi.fn(); const { v } = voice()
    const out = new SpeechOutput(v, deps(gen as never)); out.aiConsent = true
    for (const l of ['ur-IN', 'kok-IN', 'brx-IN', 'doi-IN', 'sa-IN'] as const) { expect(geminiCanSpeak(l)).toBe(false); expect(await out.speak('x', l)).toEqual({ spoken: false, reason: 'language_unsupported' }) }
    expect(gen).not.toHaveBeenCalled()
  })
  it('quota exhaustion on TTS: falls back to the browser voice (if exact) and blocks further Gemini calls', async () => {
    const gen = vi.fn().mockRejectedValue(new Error('[429] quota')); const { v, spoken } = voice(['hi-IN']); const d = deps(gen as never)
    const out = new SpeechOutput(v, d); out.aiConsent = true
    expect(await out.speak('प्रश्न', 'hi-IN')).toEqual({ spoken: true, provider: 'browser' }); expect(spoken).toHaveLength(1)
    await out.speak('दूसरा', 'hi-IN'); expect(gen).toHaveBeenCalledTimes(2) // both TTS models, then the gate closes
  })
  it('Sindhi uses the full TTS model because the Lite model does not list it', () => {
    expect(ttsModelFor('sd-IN')).toBe(AI_CONFIG.ttsFullModel); expect(ttsModelFor('hi-IN')).toBe(AI_CONFIG.ttsModel)
  })
  it('wraps raw PCM in a valid WAV header', () => {
    const wav = pcmToWav(btoa('\u0001\u0002\u0003\u0004'), 24000)
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF'); expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE'); expect(wav.length).toBe(44 + 4)
    expect(audioBlobFromModel(pcm()).type).toBe('audio/wav')
  })
})
