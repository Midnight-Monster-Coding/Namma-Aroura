import type { Language } from '../../types/request'
import { MACHINERY, OPERATIONS, URGENCY } from '../../data/machineryCategories'
import { VILLAGES, villageDisplayName } from '../../data/villageData'

export type StepId =
  | 'language' | 'village' | 'villageConfirm' | 'machinery' | 'operation' | 'landArea'
  | 'requiredDate' | 'urgency' | 'budget' | 'farmerName' | 'confirm' | 'editSelect' | 'done'

/** Order in which fields are collected after the language step. */
export const COLLECT_ORDER: StepId[] = ['village', 'machinery', 'operation', 'landArea', 'requiredDate', 'urgency', 'budget', 'farmerName']
/** Steps that may be skipped by the farmer. */
export const OPTIONAL_STEPS: StepId[] = ['budget', 'farmerName']

export interface Choice { value: string; label: string }

/** `value` is an English phrase that the parsers understand, so buttons reuse exactly the same code path as speech. */
const MACH_VALUE: Record<string, string> = { seed_drill: 'seed drill', water_tanker: 'water tanker' }
const OP_VALUE: Record<string, string> = { land_preparation: 'land preparation', transportation: 'transport', irrigation: 'irrigation' }

const W: Record<Language, Record<'yes' | 'no' | 'acre' | 'hectare' | 'today' | 'tomorrow' | 'fewDays' | 'skipDk' | 'skip', string>> = {
  'mr-IN': { yes: 'हो', no: 'नाही', acre: 'एकर', hectare: 'हेक्टर', today: 'आज', tomorrow: 'उद्या', fewDays: 'काही दिवसांत', skipDk: 'माहित नाही / वगळा', skip: 'वगळा' },
  'hi-IN': { yes: 'हाँ', no: 'नहीं', acre: 'एकड़', hectare: 'हेक्टेयर', today: 'आज', tomorrow: 'कल', fewDays: 'कुछ दिनों में', skipDk: 'पता नहीं / छोड़ें', skip: 'छोड़ें' },
  'en-IN': { yes: 'Yes', no: 'No', acre: 'Acre', hectare: 'Hectare', today: 'Today', tomorrow: 'Tomorrow', fewDays: 'In a few days', skipDk: "I don't know / Skip", skip: 'Skip' },
  'kn-IN': { yes: 'ಹೌದು', no: 'ಇಲ್ಲ', acre: 'ಎಕರೆ', hectare: 'ಹೆಕ್ಟೇರ್', today: 'ಇಂದು', tomorrow: 'ನಾಳೆ', fewDays: 'ಕೆಲವು ದಿನಗಳಲ್ಲಿ', skipDk: 'ಗೊತ್ತಿಲ್ಲ / ಬಿಡಿ', skip: 'ಬಿಡಿ' },
  'bn-IN': { yes: 'হ্যাঁ', no: 'না', acre: 'একর', hectare: 'হেক্টর', today: 'আজ', tomorrow: 'কাল', fewDays: 'কয়েক দিনে', skipDk: 'জানি না / বাদ দিন', skip: 'বাদ দিন' },
}

export function choicesFor(step: StepId, lang: Language, opts: { pendingArea?: number | null; needsUnitOnly?: boolean } = {}): Choice[] {
  switch (step) {
    case 'language':
      return [
        { value: 'marathi', label: 'मराठी' },
        { value: 'hindi', label: 'हिंदी' },
        { value: 'english', label: 'English' },
        { value: 'kannada', label: 'ಕನ್ನಡ' },
        { value: 'bengali', label: 'বাংলা' },
      ]
    case 'village':
      return VILLAGES.slice(0, 8).map((v) => ({ value: v.name, label: villageDisplayName(v, lang) }))
    case 'villageConfirm':
    case 'confirm':
      return [{ value: 'yes', label: W[lang].yes }, { value: 'no', label: W[lang].no }]
    case 'machinery':
      return MACHINERY.map((m) => ({ value: MACH_VALUE[m.id] ?? m.id, label: m.label[lang] }))
    case 'operation':
      return OPERATIONS.map((o) => ({ value: OP_VALUE[o.id] ?? o.id, label: o.label[lang] }))
    case 'landArea':
      if (opts.pendingArea != null || opts.needsUnitOnly)
        return [{ value: 'acre', label: W[lang].acre }, { value: 'hectare', label: W[lang].hectare }]
      return []
    case 'requiredDate':
      return [
        { value: 'today', label: W[lang].today },
        { value: 'tomorrow', label: W[lang].tomorrow },
        { value: 'few days', label: W[lang].fewDays },
      ]
    case 'urgency':
      return URGENCY.map((u) => ({ value: u.id, label: u.label[lang] }))
    case 'budget':
      return [{ value: 'skip', label: W[lang].skipDk }]
    case 'farmerName':
      return [{ value: 'skip', label: W[lang].skip }]
    default:
      return []
  }
}
