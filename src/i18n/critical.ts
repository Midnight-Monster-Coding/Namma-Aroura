import type { TKey } from './languages/en'

/**
 * Keys a language MUST translate before the registry may call its interface a "machine-draft" translation
 * (instead of "english-fallback"). They cover the consent, voice call, request form, place selection and error messages –
 * everything a farmer needs to complete a request safely. Other keys fall back to English one by one.
 */
export const CRITICAL_KEYS: TKey[] = [
  'home.title', 'home.cta.voice', 'home.cta.form',
  'consent.title', 'consent.p1', 'consent.p2', 'consent.p3', 'consent.p4', 'consent.p5', 'consent.agree', 'consent.start', 'consent.noMic', 'consent.form', 'consent.pickArea', 'consent.needArea',
  'call.state.listening', 'call.state.recording', 'call.state.processing', 'call.tapAnswer', 'call.type', 'call.typePlaceholder', 'call.send', 'call.confirm', 'call.change', 'call.replay', 'call.micStart', 'call.micStop', 'call.hangup', 'call.micTap',
  'result.title', 'result.track',
  'form.title', 'form.location', 'form.machinery', 'form.landSize', 'form.consent', 'form.submit',
  'loc.state', 'loc.district', 'loc.subDistrict', 'loc.village', 'loc.search', 'loc.notListed',
  'err.network', 'err.aiUnavailable', 'err.aiQuota', 'err.micDenied', 'err.transcribe', 'err.submit', 'err.villageNotFound',
]
