/**
 * Thin, lazily-loaded wrapper around the Firebase AI Logic Web SDK (Gemini Developer API backend).
 * - No Gemini API key exists in this code base: Firebase AI Logic keeps it server-side and checks App Check tokens.
 * - The SDK is imported on first use so it never weighs on the initial bundle.
 * - Everything the rest of the app needs goes through the two small functions below, so the SDK can be swapped or mocked.
 */
import { farmerFirebaseApp } from '../../services/firebase/firebaseConfig'
import { AI_CONFIG } from './aiConfig'
import { RESPONSE_JSON_SCHEMA } from './schemas'

export interface InlineAudio { mimeType: string; base64: string }
export interface ModelAudioOut { mimeType: string; base64: string }

type Sdk = typeof import('firebase/ai')
let sdkP: Promise<Sdk> | null = null
const sdk = () => (sdkP ??= import('firebase/ai'))
let aiInstance: ReturnType<Sdk['getAI']> | null = null
async function ai() {
  const s = await sdk()
  return (aiInstance ??= s.getAI(farmerFirebaseApp(), { backend: new s.GoogleAIBackend() }))
}

/** One structured-JSON generation (audio and/or text in, JSON text out). */
export async function generateJson(opts: { system: string; prompt: string; audio?: InlineAudio; signal?: AbortSignal }): Promise<string> {
  const s = await sdk()
  const model = s.getGenerativeModel(await ai(), {
    model: AI_CONFIG.interpretModel,
    systemInstruction: opts.system,
    generationConfig: { temperature: 0, maxOutputTokens: 2048, responseMimeType: 'application/json', responseJsonSchema: RESPONSE_JSON_SCHEMA as unknown as Record<string, unknown> },
  })
  // this SDK version discriminates parts with a `type` field
  const parts: Array<import('firebase/ai').Part> = []
  if (opts.audio) parts.push({ type: 'inlineData', inlineData: { mimeType: opts.audio.mimeType, data: opts.audio.base64 } })
  parts.push({ type: 'text', text: opts.prompt })
  const res = await model.generateContent(parts, opts.signal ? { signal: opts.signal } : undefined)
  return res.response.text()
}

/** One text-to-speech generation. Returns audio bytes as produced by the model (PCM or WAV). */
export async function generateSpeech(opts: { text: string; model: string; voice: string; languageCode?: string; signal?: AbortSignal }): Promise<ModelAudioOut> {
  const s = await sdk()
  const model = s.getGenerativeModel(await ai(), {
    model: opts.model,
    generationConfig: {
      responseModalities: [s.ResponseModality.AUDIO],
      speechConfig: { ...(opts.languageCode ? { languageCode: opts.languageCode } : {}), voiceConfig: { prebuiltVoiceConfig: { voiceName: opts.voice } } },
    } as never,
  })
  const res = await model.generateContent(opts.text, opts.signal ? { signal: opts.signal } : undefined)
  const part = res.response.inlineDataParts()?.[0]
  if (!part) throw new Error('response-error: no audio in response')
  return { mimeType: part.inlineData.mimeType, base64: part.inlineData.data }
}
