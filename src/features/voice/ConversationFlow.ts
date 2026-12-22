import type { Language } from '../../types/request'
import { MACHINERY, OPERATIONS, URGENCY, pickLabel } from '../../data/machineryCategories'
import { LANGUAGES } from '../../i18n/languages/registry'
import { promptLang, getPrompts } from './SpeechPrompts'

export type StepId =
  | 'language' | 'village' | 'villagePick' | 'villageConfirm' | 'machinery' | 'operation' | 'landArea'
  | 'requiredDate' | 'urgency' | 'budget' | 'farmerName' | 'confirm' | 'editSelect' | 'done'

/** Order in which fields are collected after the language step. */
export const COLLECT_ORDER: StepId[] = ['village', 'machinery', 'operation', 'landArea', 'requiredDate', 'urgency', 'budget', 'farmerName']
/** Steps that may be skipped by the farmer. */
export const OPTIONAL_STEPS: StepId[] = ['budget', 'farmerName']

export interface Choice { value: string; label: string }

/** `value` is an English phrase that the parsers understand, so buttons reuse exactly the same code path as speech. */
const MACH_VALUE: Record<string, string> = { seed_drill: 'seed drill', water_tanker: 'water tanker' }
const OP_VALUE: Record<string, string> = { land_preparation: 'land preparation', transportation: 'transport', irrigation: 'irrigation' }

const W: Partial<Record<Language, Record<'yes' | 'no' | 'acre' | 'hectare' | 'today' | 'tomorrow' | 'fewDays' | 'skipDk' | 'skip', string>>> & { 'en-IN': Record<'yes' | 'no' | 'acre' | 'hectare' | 'today' | 'tomorrow' | 'fewDays' | 'skipDk' | 'skip', string> } = {
  'mr-IN': { yes: 'हो', no: 'नाही', acre: 'एकर', hectare: 'हेक्टर', today: 'आज', tomorrow: 'उद्या', fewDays: 'काही दिवसांत', skipDk: 'माहित नाही / वगळा', skip: 'वगळा' },
  'hi-IN': { yes: 'हाँ', no: 'नहीं', acre: 'एकड़', hectare: 'हेक्टेयर', today: 'आज', tomorrow: 'कल', fewDays: 'कुछ दिनों में', skipDk: 'पता नहीं / छोड़ें', skip: 'छोड़ें' },
  'en-IN': { yes: 'Yes', no: 'No', acre: 'Acre', hectare: 'Hectare', today: 'Today', tomorrow: 'Tomorrow', fewDays: 'In a few days', skipDk: "I don't know / Skip", skip: 'Skip' },
  'kn-IN': { yes: 'ಹೌದು', no: 'ಇಲ್ಲ', acre: 'ಎಕರೆ', hectare: 'ಹೆಕ್ಟೇರ್', today: 'ಇಂದು', tomorrow: 'ನಾಳೆ', fewDays: 'ಕೆಲವು ದಿನಗಳಲ್ಲಿ', skipDk: 'ಗೊತ್ತಿಲ್ಲ / ಬಿಡಿ', skip: 'ಬಿಡಿ' },
  'bn-IN': { yes: 'হ্যাঁ', no: 'না', acre: 'একর', hectare: 'হেক্টর', today: 'আজ', tomorrow: 'কাল', fewDays: 'কয়েক দিনে', skipDk: 'জানি না / বাদ দিন', skip: 'বাদ দিন' },
}

export interface VillageChoiceInput { code: number; name: string; local?: string; sub?: string }

export function choicesFor(step: StepId, uiLang: Language, opts: { pendingArea?: number | null; needsUnitOnly?: boolean; candidates?: VillageChoiceInput[] } = {}): Choice[] {
  const lang = promptLang(uiLang)
  const w = W[lang] ?? W['en-IN']
  switch (step) {
    case 'language':
      return LANGUAGES.map((l) => ({ value: l.englishName.toLowerCase().split(' ')[0], label: l.nativeName }))
    case 'village':
      return [] // the village is spoken, typed, or picked from the official list (button in the call screen)
    case 'villagePick':
      return [
        ...(opts.candidates ?? []).map((c) => ({ value: `v:${c.code}`, label: `${c.local || c.name}${c.local && c.local !== c.name ? ` (${c.name})` : ''} · ${c.sub ?? ''} · ${c.code}`.replace(' ·  ·', ' ·') })),
        { value: 'none', label: getPrompts(lang).villageNone },
      ]
    case 'villageConfirm':
    case 'confirm':
      return [{ value: 'yes', label: w.yes }, { value: 'no', label: w.no }]
    case 'machinery':
      return MACHINERY.map((m) => ({ value: MACH_VALUE[m.id] ?? m.id, label: pickLabel(m.label, lang) }))
    case 'operation':
      return OPERATIONS.map((o) => ({ value: OP_VALUE[o.id] ?? o.id, label: pickLabel(o.label, lang) }))
    case 'landArea':
      if (opts.pendingArea != null || opts.needsUnitOnly)
        return [{ value: 'acre', label: w.acre }, { value: 'hectare', label: w.hectare }]
      return []
    case 'requiredDate':
      return [
        { value: 'today', label: w.today },
        { value: 'tomorrow', label: w.tomorrow },
        { value: 'few days', label: w.fewDays },
      ]
    case 'urgency':
      return URGENCY.map((u) => ({ value: u.id, label: pickLabel(u.label, lang) }))
    case 'budget':
      return [{ value: 'skip', label: w.skipDk }]
    case 'farmerName':
      return [{ value: 'skip', label: w.skip }]
    default:
      return []
  }
}
