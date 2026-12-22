import { describe, it, expect, beforeAll } from 'vitest'
import { LANGUAGES, SCHEDULED_LANGUAGE_IDS, getLanguage, sttStatus, ttsStatus, uiStatus, isLanguageCode } from './languages/registry'
import { LOADERS } from './languages'
import { en } from './languages/en'
import { CRITICAL_KEYS } from './critical'
import { loadDictionary, translate, hasTranslation, ALL_KEYS, sanitizeLanguage } from './i18n'
import { getLanguage as g } from './languages/registry'
import { promptLang, hasPrompts, PROMPT_LANGUAGES } from '../features/voice/SpeechPrompts'

const EXPECTED_22 = ['as-IN', 'bn-IN', 'brx-IN', 'doi-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ks-IN', 'kok-IN', 'mai-IN', 'ml-IN', 'mni-IN', 'mr-IN', 'ne-IN', 'or-IN', 'pa-IN', 'sa-IN', 'sat-IN', 'sd-IN', 'ta-IN', 'te-IN', 'ur-IN']

describe('LanguageRegistry', () => {
  it('contains all 22 Eighth Schedule languages plus English, exactly once each', () => {
    expect([...SCHEDULED_LANGUAGE_IDS].sort()).toEqual([...EXPECTED_22].sort())
    expect(LANGUAGES).toHaveLength(23)
    expect(new Set(LANGUAGES.map((l) => l.id)).size).toBe(23)
    for (const id of EXPECTED_22) expect(isLanguageCode(id)).toBe(true)
  })
  it('records names, scripts and capability data for every language', () => {
    for (const l of LANGUAGES) {
      expect(l.englishName.length).toBeGreaterThan(1); expect(l.nativeName.length).toBeGreaterThan(0); expect(l.scripts.length).toBeGreaterThan(0)
      expect(['native-reviewed', 'machine-draft', 'english-fallback']).toContain(l.ui.status)
      for (const cap of [l.stt.gemini, l.stt.browser, l.tts.gemini, l.tts.browser]) expect(['supported', 'experimental', 'unavailable']).toContain(cap.status)
    }
  })
  it('UI, speech-to-text and text-to-speech are independent capabilities', () => {
    // Urdu: interface is not translated, speech recognition is plausible, Gemini cannot speak it
    expect(uiStatus('ur-IN')).toBe('english-fallback'); expect(sttStatus('ur-IN')).toBe('experimental'); expect(g('ur-IN').tts.gemini.status).toBe('unavailable')
    // Marathi: translated draft, speech experimental
    expect(uiStatus('mr-IN')).toBe('machine-draft')
    // Bodo / Dogri / Konkani / Sanskrit: nothing can speak them
    for (const id of ['brx-IN', 'doi-IN', 'kok-IN', 'sa-IN'] as const) { expect(ttsStatus(id)).toBe('unavailable'); expect(sttStatus(id)).not.toBe('supported') }
  })
  it('Gemini TTS coverage matches the official language table (retrieved 2026-12-18)', () => {
    const documented = ['en-IN', 'as-IN', 'bn-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ks-IN', 'mai-IN', 'ml-IN', 'mni-IN', 'mr-IN', 'ne-IN', 'or-IN', 'pa-IN', 'sat-IN', 'sd-IN', 'ta-IN', 'te-IN']
    for (const l of LANGUAGES) expect(l.tts.gemini.status !== 'unavailable', l.id).toBe(documented.includes(l.id))
  })
  it('never claims "supported" without live verification, and never claims official-docs evidence for STT', () => {
    for (const l of LANGUAGES) {
      for (const cap of [l.stt.gemini, l.stt.browser, l.tts.gemini, l.tts.browser]) expect(cap.status).not.toBe('supported')
      expect(l.stt.gemini.evidence).not.toBe('official-docs')
    }
  })
  it('does not pass a made-up locale to Gemini TTS: only locales Google documents are sent, others are left to auto-detect', () => {
    for (const id of ['as-IN', 'ks-IN', 'mai-IN', 'mni-IN', 'ne-IN', 'or-IN', 'pa-IN', 'sat-IN', 'sd-IN'] as const) expect(g(id).tts.gemini.locale, id).toBeUndefined()
    for (const id of ['hi-IN', 'mr-IN', 'bn-IN', 'ta-IN', 'te-IN', 'kn-IN', 'ml-IN', 'gu-IN'] as const) expect(g(id).tts.gemini.locale).toBe(id)
  })
  it('browser locales differ from app ids where needed (Nepali = ne-NP, Punjabi = pa-guru-IN)', () => {
    expect(g('ne-IN').stt.browser.locale).toBe('ne-NP'); expect(g('pa-IN').stt.browser.locale).toBe('pa-guru-IN')
  })
  it('unknown ids fall back to English instead of crashing', () => {
    expect(sanitizeLanguage('xx')).toBe('en-IN'); expect(getLanguage('zz').id).toBe('en-IN')
  })
})

describe('UI translation files', () => {
  const loaded = new Map<string, Record<string, string>>()
  beforeAll(async () => { for (const id of Object.keys(LOADERS)) loaded.set(id, (await loadDictionary(id as never)) as Record<string, string>) })

  it('every language with a loader is registered as translated, and every translated language has a loader', () => {
    for (const l of LANGUAGES) {
      if (l.id === 'en-IN') continue
      expect(!!LOADERS[l.id], l.id).toBe(l.ui.status !== 'english-fallback')
    }
  })
  it('contain no keys that do not exist in the English source', () => {
    for (const [id, d] of loaded) for (const k of Object.keys(d)) expect(k in en, `${id}:${k}`).toBe(true)
  })
  it('translate every CRITICAL key (consent, call, form, place and error text) for machine-draft languages', () => {
    for (const [id, d] of loaded) { const missing = CRITICAL_KEYS.filter((k) => !d[k]); expect(missing, id).toEqual([]) }
  })
  it('keep {placeholders} intact', () => {
    for (const [id, d] of loaded) for (const [k, v] of Object.entries(d)) {
      const want = (en[k as keyof typeof en].match(/\{\w+\}/g) ?? []).sort().join()
      expect((v.match(/\{\w+\}/g) ?? []).sort().join(), `${id}:${k}`).toBe(want)
    }
  })
  it('contain no empty strings', () => { for (const [id, d] of loaded) for (const [k, v] of Object.entries(d)) expect(v.trim().length, `${id}:${k}`).toBeGreaterThan(0) })
  it('reports honest coverage per language', () => {
    const rows = [...loaded].map(([id, d]) => `${id}: ${Object.keys(d).length}/${ALL_KEYS.length}`)
    console.info('UI translation coverage (keys translated / total):\n' + rows.join('\n'))
    for (const [, d] of loaded) expect(Object.keys(d).length).toBeGreaterThanOrEqual(CRITICAL_KEYS.length)
  })
  it('switches language, falls back to English key by key, and never throws', async () => {
    expect(translate('mr-IN', 'consent.title')).toBe(loaded.get('mr-IN')!['consent.title'])
    expect(translate('mr-IN', 'common.back')).toBe(en['common.back']) // not translated -> English
    expect(hasTranslation('mr-IN', 'common.back')).toBe(false)
    expect(translate('mr-IN', 'call.progress', { done: 2, total: 8 })).toContain('2')
    await loadDictionary('ur-IN')
    expect(translate('ur-IN', 'consent.title')).toBe(en['consent.title']) // untranslated language is English, NOT Hindi
    expect(translate('en-IN', 'loc.count', { n: 5 })).toBe('5 villages')
  })
  it('an untranslated language never borrows another Indian language for voice prompts', () => {
    for (const id of ['gu-IN', 'ta-IN', 'ur-IN', 'sat-IN'] as const) expect(promptLang(id)).toBe('en-IN')
    expect(hasPrompts('mr-IN') && hasPrompts('hi-IN') && hasPrompts('kn-IN') && hasPrompts('bn-IN') && hasPrompts('en-IN')).toBe(true)
    expect(PROMPT_LANGUAGES.sort()).toEqual(['bn-IN', 'en-IN', 'hi-IN', 'kn-IN', 'mr-IN'])
  })
})
