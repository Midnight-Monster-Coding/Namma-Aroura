import type { TKey } from '../../i18n/i18n'

export type AiErrorKind =
  | 'disabled' | 'unavailable' | 'quota' | 'timeout' | 'network' | 'app_check' | 'bad_response' | 'unsupported_language'
  | 'audio_too_large' | 'audio_empty' | 'audio_format' | 'mic_denied' | 'mic_missing' | 'text_too_long' | 'aborted' | 'consent'

export class AiError extends Error {
  constructor(public kind: AiErrorKind, message?: string, public cause?: unknown) { super(message ?? kind) }
  /** transient errors are worth one more try; quota / permission / format errors are not */
  get retryable() { return this.kind === 'network' || this.kind === 'timeout' || this.kind === 'unavailable' }
}

/** farmer-facing translation key for each error kind (shown in the selected UI language) */
export const ERROR_KEY: Record<AiErrorKind, TKey> = {
  disabled: 'err.aiUnavailable', unavailable: 'err.aiUnavailable', quota: 'err.aiQuota', timeout: 'err.aiTimeout', network: 'err.network',
  app_check: 'err.aiUnavailable', bad_response: 'err.transcribe', unsupported_language: 'err.sttLang',
  audio_too_large: 'err.audioTooLong', audio_empty: 'err.audioEmpty', audio_format: 'err.audioFormat', mic_denied: 'err.micDenied',
  mic_missing: 'err.micMissing', text_too_long: 'err.generic', aborted: 'err.generic', consent: 'err.aiUnavailable',
}

/** Map anything thrown by the Firebase AI SDK / fetch / MediaRecorder into an AiError. */
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e
  const err = e as { name?: string; code?: string; message?: string; customErrorData?: { status?: number } }
  const msg = String(err?.message ?? '')
  const status = err?.customErrorData?.status ?? Number(/\[(\d{3})[^\]]*\]/.exec(msg)?.[1] ?? /\b(429|403|401|503|500)\b/.exec(msg)?.[1] ?? 0)
  const code = String(err?.code ?? '')
  if (err?.name === 'AbortError') return new AiError('aborted', msg, e)
  if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') return new AiError('mic_denied', msg, e)
  if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') return new AiError('mic_missing', msg, e)
  if (status === 429 || /quota|rate.?limit|RESOURCE_EXHAUSTED|too many requests/i.test(msg)) return new AiError('quota', msg, e)
  if (/app.?check|attestation|token.*(invalid|missing)/i.test(msg) || ((status === 401 || status === 403) && /check/i.test(msg))) return new AiError('app_check', msg, e)
  // 401 = the server rejected the caller (App Check / API key): retrying cannot help
  if (status === 401) return new AiError('app_check', msg, e)
  if (status === 403 || /api-not-enabled|permission|API has not been used/i.test(msg + code)) return new AiError('unavailable', msg, e)
  if (code.includes('fetch-error') || /network|failed to fetch|offline|load failed/i.test(msg)) return new AiError('network', msg, e)
  if (code.includes('parse-failed') || code.includes('response-error')) return new AiError('bad_response', msg, e)
  if (status >= 500) return new AiError('unavailable', msg, e)
  return new AiError('unavailable', msg, e)
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Retry transient failures with exponential backoff + jitter. Never retries quota/permission/format errors. */
export async function withRetry<T>(fn: (attempt: number) => Promise<T>, opts: { retries: number; baseMs: number; sleepFn?: (ms: number) => Promise<void> }): Promise<T> {
  let last: AiError | null = null
  for (let i = 0; i <= opts.retries; i++) {
    try { return await fn(i) } catch (e) {
      last = toAiError(e)
      if (!last.retryable || i === opts.retries) throw last
      await (opts.sleepFn ?? sleep)(opts.baseMs * 2 ** i + Math.floor(Math.random() * 150))
    }
  }
  throw last ?? new AiError('unavailable')
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new AiError('timeout')), ms)
    p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
  })
}

/** Remembers quota exhaustion so we stop hammering the API for a while (and tell the farmer once). */
export class QuotaGate {
  private until = 0
  private strikes = 0
  /** with a `key` the pause survives page reloads; repeated quota errors double it, up to 30 minutes */
  constructor(private now: () => number = () => Date.now(), private cooldownMs = 60_000, private key?: string) {
    try { const s = key ? JSON.parse(localStorage.getItem(key) ?? 'null') : null; if (s) { this.until = s.until; this.strikes = s.strikes } } catch { /* storage unavailable */ }
  }
  private save() { try { if (this.key) localStorage.setItem(this.key, JSON.stringify({ until: this.until, strikes: this.strikes })) } catch { /* storage unavailable */ } }
  trip() {
    if (this.blocked) return
    if (this.now() - this.until > 3_600_000) this.strikes = 0
    this.until = this.now() + Math.min(this.cooldownMs * 2 ** this.strikes++, 1_800_000)
    this.save()
  }
  get blocked() { return this.now() < this.until }
  reset() { this.until = 0; this.strikes = 0; this.save() }
}
