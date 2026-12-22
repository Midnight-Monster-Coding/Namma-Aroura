/**
 * LanguageRegistry – the ONE place that knows which languages exist and what each can do.
 *
 * Three independent capability systems (never conflate them):
 *   1. ui   – is the farmer-facing interface translated?
 *   2. stt  – can the farmer SPEAK in this language (speech-to-text)?
 *   3. tts  – can the app SPEAK to the farmer in this language (text-to-speech)?
 *
 * Capability status values
 *   supported    – verified end-to-end in this app (a recorded live test exists). Nothing is "supported"
 *                  by default: promote an entry only after running the checklist in docs/LANGUAGES.md.
 *   experimental – documented/likely to work with at least one provider, but NOT verified end-to-end here,
 *                  or depends on browser/device. The UI labels it "Experimental".
 *   unavailable  – no provider known to handle this language. The UI never offers voice for it.
 *
 * `evidence` records where a claim comes from so nobody mistakes an assumption for a fact:
 *   official-docs     – the provider's own documentation (retrieved 2026-12-18/19, see docs/LANGUAGES.md)
 *   runtime-detection – decided at run time on the user's device (browser voices / recognition errors)
 *   assumption        – plausible but unverified; kept 'experimental' at best
 *   none              – nothing known
 */

export type Support = 'supported' | 'experimental' | 'unavailable'
export type Evidence = 'official-docs' | 'runtime-detection' | 'assumption' | 'none'
export type UiStatus = 'native-reviewed' | 'machine-draft' | 'english-fallback'

export interface ProviderCap {
  status: Support
  /** identifier to pass to that provider; undefined => do not pass a locale (let the provider auto-detect) */
  locale?: string
  evidence: Evidence
  note?: string
}

export interface LanguageEntry {
  /** application-level identifier (NOT necessarily a valid locale for any speech provider) */
  id: LanguageCode
  englishName: string
  nativeName: string
  /** main script(s) the language is written in */
  scripts: string[]
  rtl: boolean
  /** ISO 639-1/2/3 code used for the HTML lang attribute */
  htmlLang: string
  ui: { status: UiStatus; note?: string }
  stt: { gemini: ProviderCap; browser: ProviderCap }
  tts: { gemini: ProviderCap; browser: ProviderCap }
  limitations: string[]
}

export const SCHEDULED_LANGUAGE_IDS = [
  'as-IN', 'bn-IN', 'brx-IN', 'doi-IN', 'gu-IN', 'hi-IN', 'kn-IN', 'ks-IN', 'kok-IN', 'mai-IN', 'ml-IN',
  'mni-IN', 'mr-IN', 'ne-IN', 'or-IN', 'pa-IN', 'sa-IN', 'sat-IN', 'sd-IN', 'ta-IN', 'te-IN', 'ur-IN',
] as const
export type ScheduledLanguageId = (typeof SCHEDULED_LANGUAGE_IDS)[number]
/** English is not in the Eighth Schedule but is always offered (and is the translation fallback). */
export type LanguageCode = ScheduledLanguageId | 'en-IN'

const none = (note?: string): ProviderCap => ({ status: 'unavailable', evidence: 'none', note })
const docs = (locale?: string, note?: string): ProviderCap => ({ status: 'experimental', locale, evidence: 'official-docs', note })
const browser = (locale: string, note?: string): ProviderCap => ({ status: 'experimental', locale, evidence: 'assumption', note: note ?? 'Depends on browser and device; checked at run time.' })
/** Gemini audio understanding is available for any language in principle; accuracy for each Indian language is unverified here. */
const geminiStt = (note?: string): ProviderCap => ({ status: 'experimental', evidence: 'assumption', note: note ?? 'Accuracy not yet verified for this language in this app. Transcript is always shown for correction.' })
const browserTts = (locale: string): ProviderCap => ({ status: 'experimental', locale, evidence: 'runtime-detection', note: 'Only works if the device has an installed voice for this language.' })
const noBrowserTts: ProviderCap = { status: 'unavailable', evidence: 'none', note: 'No browser voice is expected for this language.' }

const L = (e: Omit<LanguageEntry, 'rtl' | 'limitations'> & { rtl?: boolean; limitations?: string[] }): LanguageEntry => ({ rtl: false, limitations: [], ...e })

/**
 * Gemini TTS coverage below was read from the Firebase AI Logic "Generate speech" page (supported-languages
 * table for gemini-3.8-flash-tts and gemini-3.8-flash-lite-tts). Bodo, Dogri, Konkani, Sanskrit and Urdu are NOT
 * in that table. Sindhi is listed for gemini-3.8-flash-tts only (not the Lite model).
 */
export const LANGUAGES: LanguageEntry[] = [
  L({ id: 'en-IN', englishName: 'English', nativeName: 'English', scripts: ['Latin'], htmlLang: 'en', ui: { status: 'native-reviewed', note: 'Source language of all strings.' },
    stt: { gemini: geminiStt(), browser: browser('en-IN') }, tts: { gemini: docs('en-IN'), browser: browserTts('en-IN') } }),

  L({ id: 'as-IN', englishName: 'Assamese', nativeName: 'অসমীয়া', scripts: ['Bengali–Assamese'], htmlLang: 'as', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt(), browser: none('No browser recognition locale is known for Assamese.') }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS language table; locale left to auto-detect.'), browser: noBrowserTts } }),
  L({ id: 'bn-IN', englishName: 'Bengali', nativeName: 'বাংলা', scripts: ['Bengali'], htmlLang: 'bn', ui: { status: 'machine-draft', note: 'Existing translation from the original prototype; agricultural terms need native review.' },
    stt: { gemini: geminiStt(), browser: browser('bn-IN') }, tts: { gemini: docs('bn-IN'), browser: browserTts('bn-IN') } }),
  L({ id: 'brx-IN', englishName: 'Bodo', nativeName: 'बड़ो', scripts: ['Devanagari'], htmlLang: 'brx', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('No evidence that Gemini transcribes Bodo reliably; treat as best-effort.'), browser: none() }, tts: { gemini: none('Not in the Gemini TTS language table.'), browser: noBrowserTts },
    limitations: ['No spoken questions available: use text and buttons.', 'Never voiced with Hindi as a substitute.'] }),
  L({ id: 'doi-IN', englishName: 'Dogri', nativeName: 'डोगरी', scripts: ['Devanagari'], htmlLang: 'doi', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('No evidence that Gemini transcribes Dogri reliably; treat as best-effort.'), browser: none() }, tts: { gemini: none('Not in the Gemini TTS language table.'), browser: noBrowserTts },
    limitations: ['No spoken questions available: use text and buttons.'] }),
  L({ id: 'gu-IN', englishName: 'Gujarati', nativeName: 'ગુજરાતી', scripts: ['Gujarati'], htmlLang: 'gu', ui: { status: 'machine-draft' },
    stt: { gemini: geminiStt(), browser: browser('gu-IN') }, tts: { gemini: docs('gu-IN'), browser: browserTts('gu-IN') } }),
  L({ id: 'hi-IN', englishName: 'Hindi', nativeName: 'हिन्दी', scripts: ['Devanagari'], htmlLang: 'hi', ui: { status: 'machine-draft', note: 'Existing translation from the original prototype; agricultural terms need native review.' },
    stt: { gemini: geminiStt(), browser: browser('hi-IN') }, tts: { gemini: docs('hi-IN'), browser: browserTts('hi-IN') } }),
  L({ id: 'kn-IN', englishName: 'Kannada', nativeName: 'ಕನ್ನಡ', scripts: ['Kannada'], htmlLang: 'kn', ui: { status: 'machine-draft', note: 'Existing translation from the original prototype; agricultural terms need native review.' },
    stt: { gemini: geminiStt(), browser: browser('kn-IN') }, tts: { gemini: docs('kn-IN'), browser: browserTts('kn-IN') } }),
  L({ id: 'ks-IN', englishName: 'Kashmiri', nativeName: 'کٲشُر', scripts: ['Perso-Arabic', 'Devanagari'], rtl: true, htmlLang: 'ks', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('Low-resource language; expect poor accuracy.'), browser: none() }, tts: { gemini: docs(undefined, 'Listed (Arabic and Devanagari script) in the Gemini TTS table; locale left to auto-detect.'), browser: noBrowserTts },
    limitations: ['Two scripts are in use; the app does not yet choose between them.'] }),
  L({ id: 'kok-IN', englishName: 'Konkani', nativeName: 'कोंकणी', scripts: ['Devanagari', 'Kannada', 'Latin'], htmlLang: 'kok', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('No evidence that Gemini transcribes Konkani reliably; treat as best-effort.'), browser: none() }, tts: { gemini: none('Not in the Gemini TTS language table.'), browser: noBrowserTts },
    limitations: ['No spoken questions available: use text and buttons.'] }),
  L({ id: 'mai-IN', englishName: 'Maithili', nativeName: 'मैथिली', scripts: ['Devanagari'], htmlLang: 'mai', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('Low-resource language; expect poor accuracy.'), browser: none() }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: noBrowserTts } }),
  L({ id: 'ml-IN', englishName: 'Malayalam', nativeName: 'മലയാളം', scripts: ['Malayalam'], htmlLang: 'ml', ui: { status: 'machine-draft' },
    stt: { gemini: geminiStt(), browser: browser('ml-IN') }, tts: { gemini: docs('ml-IN'), browser: browserTts('ml-IN') } }),
  L({ id: 'mni-IN', englishName: 'Manipuri (Meitei)', nativeName: 'ꯃꯩꯇꯩꯂꯣꯟ', scripts: ['Meitei Mayek', 'Bengali–Assamese'], htmlLang: 'mni', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('Low-resource language; expect poor accuracy.'), browser: none() }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: noBrowserTts } }),
  L({ id: 'mr-IN', englishName: 'Marathi', nativeName: 'मराठी', scripts: ['Devanagari'], htmlLang: 'mr', ui: { status: 'machine-draft', note: 'Existing translation from the original prototype; agricultural terms need native review.' },
    stt: { gemini: geminiStt(), browser: browser('mr-IN') }, tts: { gemini: docs('mr-IN'), browser: browserTts('mr-IN') },
    limitations: ['Browser Marathi voices are often missing; the app will NOT silently use a Hindi voice.'] }),
  L({ id: 'ne-IN', englishName: 'Nepali', nativeName: 'नेपाली', scripts: ['Devanagari'], htmlLang: 'ne', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt(), browser: browser('ne-NP', 'Browsers use ne-NP, not ne-IN.') }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: browserTts('ne-NP') } }),
  L({ id: 'or-IN', englishName: 'Odia', nativeName: 'ଓଡ଼ିଆ', scripts: ['Odia'], htmlLang: 'or', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt(), browser: none() }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: noBrowserTts } }),
  L({ id: 'pa-IN', englishName: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', scripts: ['Gurmukhi'], htmlLang: 'pa', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt(), browser: browser('pa-guru-IN', 'Chrome identifies Gurmukhi Punjabi as pa-guru-IN.') }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: browserTts('pa-IN') } }),
  L({ id: 'sa-IN', englishName: 'Sanskrit', nativeName: 'संस्कृतम्', scripts: ['Devanagari'], htmlLang: 'sa', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('No evidence that Gemini transcribes Sanskrit reliably; treat as best-effort.'), browser: none() }, tts: { gemini: none('Not in the Gemini TTS language table.'), browser: noBrowserTts },
    limitations: ['No spoken questions available: use text and buttons.'] }),
  L({ id: 'sat-IN', englishName: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', scripts: ['Ol Chiki'], htmlLang: 'sat', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('Low-resource language; expect poor accuracy.'), browser: none() }, tts: { gemini: docs(undefined, 'Listed in the Gemini TTS table; locale left to auto-detect.'), browser: noBrowserTts },
    limitations: ['Ol Chiki text may not render on older devices (font support).'] }),
  L({ id: 'sd-IN', englishName: 'Sindhi', nativeName: 'سنڌي', scripts: ['Perso-Arabic', 'Devanagari'], rtl: true, htmlLang: 'sd', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt('Low-resource language; expect poor accuracy.'), browser: none() }, tts: { gemini: docs(undefined, 'Listed for gemini-3.8-flash-tts only, NOT for the Lite model.'), browser: noBrowserTts } }),
  L({ id: 'ta-IN', englishName: 'Tamil', nativeName: 'தமிழ்', scripts: ['Tamil'], htmlLang: 'ta', ui: { status: 'machine-draft' },
    stt: { gemini: geminiStt(), browser: browser('ta-IN') }, tts: { gemini: docs('ta-IN'), browser: browserTts('ta-IN') } }),
  L({ id: 'te-IN', englishName: 'Telugu', nativeName: 'తెలుగు', scripts: ['Telugu'], htmlLang: 'te', ui: { status: 'machine-draft' },
    stt: { gemini: geminiStt(), browser: browser('te-IN') }, tts: { gemini: docs('te-IN'), browser: browserTts('te-IN') } }),
  L({ id: 'ur-IN', englishName: 'Urdu', nativeName: 'اردو', scripts: ['Perso-Arabic'], rtl: true, htmlLang: 'ur', ui: { status: 'english-fallback' },
    stt: { gemini: geminiStt(), browser: browser('ur-IN') }, tts: { gemini: none('Urdu is not in the Gemini TTS language table (only Arabic and Persian are).'), browser: browserTts('ur-IN') },
    limitations: ['Gemini cannot speak Urdu: only a device voice (if installed) can.'] }),
]

const BY_ID = new Map<string, LanguageEntry>(LANGUAGES.map((l) => [l.id, l]))
export const DEFAULT_LANGUAGE: LanguageCode = 'en-IN'

export const isLanguageCode = (x: unknown): x is LanguageCode => typeof x === 'string' && BY_ID.has(x)
export const getLanguage = (id: string | null | undefined): LanguageEntry => BY_ID.get(id ?? '') ?? BY_ID.get(DEFAULT_LANGUAGE)!
export const ALL_LANGUAGE_IDS: LanguageCode[] = LANGUAGES.map((l) => l.id)
export const SCHEDULED_LANGUAGES = LANGUAGES.filter((l) => l.id !== 'en-IN')

const rank: Record<Support, number> = { supported: 2, experimental: 1, unavailable: 0 }
const best = (a: ProviderCap, b: ProviderCap): Support => (rank[a.status] >= rank[b.status] ? a.status : b.status)

/** Best status across all providers. This is what badges show. */
export const sttStatus = (id: LanguageCode): Support => { const l = getLanguage(id); return best(l.stt.gemini, l.stt.browser) }
export const ttsStatus = (id: LanguageCode): Support => { const l = getLanguage(id); return best(l.tts.gemini, l.tts.browser) }
export const uiStatus = (id: LanguageCode): UiStatus => getLanguage(id).ui.status
export const hasUiTranslation = (id: LanguageCode): boolean => getLanguage(id).ui.status !== 'english-fallback'

export const SUPPORT_LABEL: Record<Support, string> = { supported: 'Supported', experimental: 'Experimental', unavailable: 'Not available' }
