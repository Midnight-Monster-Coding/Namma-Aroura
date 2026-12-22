/**
 * Single place for every AI setting and model name. Nothing else in the codebase hard-codes a model.
 * All models below were chosen because Google lists them as usable on the no-cost (Spark / free) tier – re-check
 * https://firebase.google.com/docs/ai-logic/pricing and https://ai.google.dev/gemini-api/docs/pricing before changing.
 * Free tiers have quotas (they are NOT unlimited), so every call has a graceful fallback.
 */
import { IS_DEMO } from '../../services/config'

const env = import.meta.env
const flag = (v: unknown, dflt: boolean) => (v === undefined || v === '' ? dflt : String(v).toLowerCase() !== 'false')

export const AI_CONFIG = {
  /** master switch: VITE_AI_ENABLED=false turns every AI feature off (manual + browser paths remain) */
  enabled: flag(env.VITE_AI_ENABLED, true),
  ttsEnabled: flag(env.VITE_AI_TTS_ENABLED, true),
  /** audio understanding + structured interpretation */
  interpretModel: (env.VITE_GEMINI_MODEL as string) || 'gemini-3.8-flash',
  /** text-to-speech: Lite for everyday prompts, full model only for languages Lite does not cover (Sindhi) */
  ttsModel: (env.VITE_GEMINI_TTS_MODEL as string) || 'gemini-3.8-flash-lite-tts',
  ttsFullModel: (env.VITE_GEMINI_TTS_FULL_MODEL as string) || 'gemini-3.8-flash-tts',
  ttsVoice: (env.VITE_GEMINI_TTS_VOICE as string) || 'Kore',
  /** the Lite TTS model does not list Sindhi */
  ttsFullOnlyLanguages: ['sd-IN'] as string[],
  /** audio / request limits (inline data limit is 20 MB; we stay far below it for short answers) */
  maxRecordMs: 20_000,
  minRecordMs: 500,
  maxAudioBytes: 1_500_000,
  maxTextChars: 300,
  timeoutMs: 25_000,
  maxRetries: 2,
  retryBaseMs: 600,
  /** after a quota error, stop calling Gemini for this long */
  quotaCooldownMs: 60_000,
  /** TTS text length cap (prompts are short; guards against accidental large requests) */
  maxTtsChars: 600,
} as const

/** AI needs Firebase (App Check + AI Logic are Firebase features). In demo mode there is no AI. */
export const aiConfigured = () => AI_CONFIG.enabled && !IS_DEMO
