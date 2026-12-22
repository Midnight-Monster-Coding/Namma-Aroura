/** Prints the language capability matrix straight from the registry + dictionaries (so docs can never drift from code).  npx vite-node scripts/language-matrix.ts */
import { LANGUAGES } from '../src/i18n/languages/registry'
import { LOADERS } from '../src/i18n/languages'
import { ALL_KEYS } from '../src/i18n/i18n'
import { CRITICAL_KEYS } from '../src/i18n/critical'
import { hasPrompts } from '../src/features/voice/SpeechPrompts'

const ui = { 'native-reviewed': 'reviewed', 'machine-draft': 'machine draft', 'english-fallback': 'English fallback' } as const
const rows: string[] = ['| Language | Native name | Interface (keys translated) | Spoken questions in own language | Speak to app: Gemini | Speak to app: browser | App speaks: Gemini TTS | App speaks: browser voice |', '|---|---|---|---|---|---|---|---|']
for (const l of LANGUAGES) {
  const n = l.id === 'en-IN' ? ALL_KEYS.length : LOADERS[l.id] ? Object.keys((await LOADERS[l.id]!()) ).length : 0
  const cap = (c: { status: string; locale?: string }) => c.status === 'unavailable' ? 'not available' : `${c.status}${c.locale ? ` (${c.locale})` : ''}`
  rows.push(`| ${l.englishName} \`${l.id}\` | ${l.nativeName} | ${ui[l.ui.status]}${n ? ` (${n}/${ALL_KEYS.length})` : ''} | ${hasPrompts(l.id) ? 'yes (hand-written)' : 'no – English text shown'} | ${cap(l.stt.gemini)} | ${cap(l.stt.browser)} | ${cap(l.tts.gemini)} | ${cap(l.tts.browser)} |`)
}
console.log(rows.join('\n'))
console.log(`\nTotal interface keys: ${ALL_KEYS.length}; critical set required for "machine draft": ${CRITICAL_KEYS.length}`)
