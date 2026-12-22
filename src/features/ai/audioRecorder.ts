/**
 * Short-utterance recorder on top of MediaRecorder. One tap starts, one tap stops; the audio never leaves memory
 * unless the caller sends it, and `dispose()` stops every track and drops the buffers.
 * We never stream continuously: only the finished short recording is sent for processing.
 */
import { AI_CONFIG } from './aiConfig'
import { AiError, toAiError } from './aiErrors'

/** Types Gemini accepts that browsers commonly produce, best first (Chrome: webm/opus, Safari: mp4, Firefox: ogg). */
const CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg']

export const isRecorderSupported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'
export function pickMimeType(isTypeSupported: (t: string) => boolean = (t) => MediaRecorder.isTypeSupported(t)): string | null {
  return CANDIDATES.find((t) => { try { return isTypeSupported(t) } catch { return false } }) ?? null
}
/** MediaRecorder reports e.g. "audio/webm;codecs=opus"; Gemini wants the bare type. */
export const baseMime = (t: string) => t.split(';')[0].trim()

export interface Recording { blob: Blob; mimeType: string; durationMs: number }

export class AudioRecorder {
  private stream: MediaStream | null = null
  private rec: MediaRecorder | null = null
  private chunks: Blob[] = []
  private startedAt = 0
  private stopTimer: ReturnType<typeof setTimeout> | null = null
  private done: Promise<Recording> | null = null
  private cancelled = false
  private gen = 0
  onAutoStop: (() => void) | null = null

  get active() { return this.rec?.state === 'recording' }

  /**
   * Hands-free: record one answer, stopping after a short silence.
   * Resolves null when nobody spoke (nothing is kept or sent).
   */
  async listenOnce(onStart?: () => void, noSpeechMs = 9000, silenceMs = 1400): Promise<Recording | null> {
    const Ctx: typeof AudioContext | undefined = window.AudioContext ?? (window as any).webkitAudioContext
    if (!Ctx) throw new AiError('audio_format', 'AudioContext unavailable')
    await this.start()
    const done = this.done!
    const stream = this.stream!
    const ctx = new Ctx()
    let timer: ReturnType<typeof setInterval> | undefined
    let silent = false
    try {
      await Promise.race([ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 500))])
      if (ctx.state !== 'running') { this.cancel(); throw new AiError('audio_format', 'audio level meter blocked') }
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      ctx.createMediaStreamSource(stream).connect(analyser)
      const buf = new Float32Array(analyser.fftSize)
      const begun = Date.now()
      let floor = 0.01, peak = 0, voiced = 0, lastVoice = 0
      onStart?.()
      timer = setInterval(() => {
        if (!this.active) return
        analyser.getFloatTimeDomainData(buf)
        const rms = Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length)
        floor = Math.min(floor, Math.max(rms, 0.003))
        const now = Date.now()
        peak = Math.max(peak, rms)
        // quiet voices count; once someone has spoken, anything far below their level is background noise
        if (rms > Math.max(Math.min(0.04, Math.max(0.008, floor * 2.5)), peak * 0.2)) { voiced++; lastVoice = now }
        if (voiced >= 3) { if (now - lastVoice >= silenceMs) this.stopSilently() }
        else if (now - begun >= noSpeechMs) { silent = true; this.cancel() }
      }, 100)
      return await done
    } catch (e) {
      if (silent) return null
      throw e
    } finally {
      clearInterval(timer)
      void ctx.close().catch(() => {})
    }
  }

  async start(): Promise<void> {
    if (!isRecorderSupported()) throw new AiError('audio_format', 'MediaRecorder unavailable')
    const mime = pickMimeType()
    if (!mime) throw new AiError('audio_format', 'No supported audio MIME type')
    this.dispose()
    this.cancelled = false
    const gen = this.gen
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }) } catch (e) { throw toAiError(e) }
    if (gen !== this.gen) { this.release(); throw new AiError('aborted') } // cancelled while the mic was opening
    this.chunks = []
    const rec = new MediaRecorder(this.stream, { mimeType: mime, audioBitsPerSecond: 32_000 })
    this.rec = rec
    this.done = new Promise<Recording>((resolve, reject) => {
      rec.ondataavailable = (ev) => { if (ev.data.size) this.chunks.push(ev.data) }
      rec.onerror = () => reject(new AiError('audio_format', 'recorder error'))
      rec.onstop = () => {
        const durationMs = Date.now() - this.startedAt
        const blob = new Blob(this.chunks, { type: baseMime(rec.mimeType || mime) })
        this.release()
        if (this.cancelled) return reject(new AiError('aborted'))
        if (durationMs < AI_CONFIG.minRecordMs || blob.size === 0) return reject(new AiError('audio_empty'))
        if (blob.size > AI_CONFIG.maxAudioBytes) return reject(new AiError('audio_too_large'))
        resolve({ blob, mimeType: blob.type, durationMs })
      }
    })
    this.done.catch(() => {}) // avoid unhandled rejection when cancelled
    this.startedAt = Date.now()
    rec.start()
    this.stopTimer = setTimeout(() => { this.onAutoStop?.(); this.stopSilently() }, AI_CONFIG.maxRecordMs)
  }

  private stopSilently() { try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop() } catch { /* already stopped */ } }

  /** Stop and return the finished recording. */
  async stop(): Promise<Recording> {
    if (!this.done) throw new AiError('audio_empty')
    this.stopSilently()
    return this.done
  }
  /** Stop and throw everything away. */
  cancel() { this.gen++; this.cancelled = true; this.stopSilently(); this.release() }
  dispose() { this.cancel(); this.chunks = []; this.done = null }

  private release() {
    if (this.stopTimer) { clearTimeout(this.stopTimer); this.stopTimer = null }
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
  }
}

export async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(s)
}
