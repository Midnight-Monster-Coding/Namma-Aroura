import type { MachineryType, Operation, Urgency, RequestStatus, Language } from '../types/request'

/** Labels exist for some languages only; everything else falls back to English (never to another Indian language). */
export type L3 = Partial<Record<Language, string>> & { 'en-IN': string }
export const pickLabel = (l: L3, lang: Language): string => l[lang] ?? l['en-IN']

export const MACHINERY: { id: MachineryType; label: L3; operations: Operation[] }[] = [
  { id: 'tractor', label: { 'en-IN': 'Tractor', 'mr-IN': 'ट्रॅक्टर', 'hi-IN': 'ट्रैक्टर', 'kn-IN': 'ಟ್ರ್ಯಾಕ್ಟರ್', 'bn-IN': 'ট্র্যাক্টর' }, operations: ['ploughing', 'land_preparation', 'transportation', 'sowing', 'irrigation', 'other'] },
  { id: 'rotavator', label: { 'en-IN': 'Rotavator', 'mr-IN': 'रोटावेटर', 'hi-IN': 'रोटावेटर', 'kn-IN': 'ರೋಟಾವೇಟರ್', 'bn-IN': 'রোটাভেটর' }, operations: ['land_preparation', 'ploughing'] },
  { id: 'harvester', label: { 'en-IN': 'Harvester', 'mr-IN': 'हार्वेस्टर', 'hi-IN': 'हार्वेस्टर', 'kn-IN': 'ಹಾರ್ವೆಸ್ಟರ್', 'bn-IN': 'হারভেস্টার' }, operations: ['harvesting'] },
  { id: 'sprayer', label: { 'en-IN': 'Sprayer', 'mr-IN': 'फवारणी यंत्र', 'hi-IN': 'स्प्रेयर', 'kn-IN': 'ಸಿಂಪರಣೆ ಯಂತ್ರ', 'bn-IN': 'স্প্রেয়ার' }, operations: ['spraying'] },
  { id: 'seed_drill', label: { 'en-IN': 'Seed drill', 'mr-IN': 'पेरणी यंत्र', 'hi-IN': 'सीड ड्रिल', 'kn-IN': 'ಬಿತ್ತನೆ ಯಂತ್ರ', 'bn-IN': 'সিড ড্রিল' }, operations: ['sowing'] },
  { id: 'thresher', label: { 'en-IN': 'Thresher', 'mr-IN': 'मळणी यंत्र', 'hi-IN': 'थ्रेशर', 'kn-IN': 'ಒಕ್ಕಣೆ ಯಂತ್ರ', 'bn-IN': 'মাড়াই মেশিন' }, operations: ['harvesting'] },
  { id: 'cultivator', label: { 'en-IN': 'Cultivator', 'mr-IN': 'कल्टीव्हेटर', 'hi-IN': 'कल्टीवेटर', 'kn-IN': 'ಕಲ್ಟಿವೇಟರ್', 'bn-IN': 'কালটিভেটর' }, operations: ['ploughing', 'land_preparation'] },
  { id: 'plough', label: { 'en-IN': 'Plough', 'mr-IN': 'नांगर', 'hi-IN': 'हल / प्लाउ', 'kn-IN': 'ನೇಗಿಲು', 'bn-IN': 'লাঙ্গল' }, operations: ['ploughing', 'land_preparation'] },
  { id: 'water_tanker', label: { 'en-IN': 'Water tanker', 'mr-IN': 'पाण्याचा टँकर', 'hi-IN': 'पानी का टैंकर', 'kn-IN': 'ನೀರಿನ ಟ್ಯಾಂಕರ್', 'bn-IN': 'জলের ট্যাঙ্কার' }, operations: ['irrigation', 'spraying', 'transportation'] },
  { id: 'other', label: { 'en-IN': 'Other', 'mr-IN': 'इतर', 'hi-IN': 'अन्य', 'kn-IN': 'ಇತರೆ', 'bn-IN': 'অন্যান্য' }, operations: [] },
]

export const OPERATIONS: { id: Operation; label: L3 }[] = [
  { id: 'ploughing', label: { 'en-IN': 'Ploughing', 'mr-IN': 'नांगरणी', 'hi-IN': 'जुताई', 'kn-IN': 'ಉಳುಮೆ', 'bn-IN': 'চাষ' } },
  { id: 'sowing', label: { 'en-IN': 'Sowing', 'mr-IN': 'पेरणी', 'hi-IN': 'बुवाई', 'kn-IN': 'ಬಿತ್ತನೆ', 'bn-IN': 'বপন' } },
  { id: 'harvesting', label: { 'en-IN': 'Harvesting', 'mr-IN': 'कापणी', 'hi-IN': 'कटाई', 'kn-IN': 'ಕೊಯ್ಲು', 'bn-IN': 'ফসল কাটা' } },
  { id: 'spraying', label: { 'en-IN': 'Spraying', 'mr-IN': 'फवारणी', 'hi-IN': 'छिड़काव', 'kn-IN': 'ಸಿಂಪರಣೆ', 'bn-IN': 'স্প্রে করা' } },
  { id: 'land_preparation', label: { 'en-IN': 'Land preparation', 'mr-IN': 'मशागत', 'hi-IN': 'खेत की तैयारी', 'kn-IN': 'ಭೂಮಿ ಸಿದ್ಧತೆ', 'bn-IN': 'জমি তৈরি' } },
  { id: 'transportation', label: { 'en-IN': 'Transportation', 'mr-IN': 'वाहतूक', 'hi-IN': 'ढुलाई', 'kn-IN': 'ಸಾಗಾಣಿಕೆ', 'bn-IN': 'পরিবহন' } },
  { id: 'irrigation', label: { 'en-IN': 'Irrigation work', 'mr-IN': 'सिंचन कामे', 'hi-IN': 'सिंचाई का काम', 'kn-IN': 'ನೀರಾವರಿ ಕೆಲಸ', 'bn-IN': 'সেচের কাজ' } },
  { id: 'other', label: { 'en-IN': 'Other', 'mr-IN': 'इतर', 'hi-IN': 'अन्य', 'kn-IN': 'ಇತರೆ', 'bn-IN': 'অন্যান্য' } },
]

export const URGENCY: { id: Urgency; label: L3 }[] = [
  { id: 'normal', label: { 'en-IN': 'Normal', 'mr-IN': 'सामान्य', 'hi-IN': 'सामान्य', 'kn-IN': 'ಸಾಮಾನ್ಯ', 'bn-IN': 'স্বাভাবিক' } },
  { id: 'high', label: { 'en-IN': 'High (urgent)', 'mr-IN': 'तातडीची', 'hi-IN': 'जरूरी', 'kn-IN': 'ತುರ್ತು', 'bn-IN': 'জরুরি' } },
  { id: 'emergency', label: { 'en-IN': 'Emergency', 'mr-IN': 'आणीबाणी', 'hi-IN': 'आपातकालीन', 'kn-IN': 'ತುರ್ತುಪರಿಸ್ಥಿತಿ', 'bn-IN': 'জরুরি অবস্থা' } },
]

export const STATUS_LABEL: Record<RequestStatus, string> = {
  open: 'Open',
  quoted: 'Quote received',
  accepted: 'Accepted',
  scheduled: 'Service scheduled',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export const machineryLabel = (id: MachineryType, lang: Language = 'en-IN') =>
  pickLabel(MACHINERY.find((m) => m.id === id)?.label ?? { 'en-IN': id }, lang)
export const operationLabel = (id: Operation, lang: Language = 'en-IN') =>
  pickLabel(OPERATIONS.find((o) => o.id === id)?.label ?? { 'en-IN': id }, lang)
export const urgencyLabel = (id: Urgency, lang: Language = 'en-IN') =>
  pickLabel(URGENCY.find((u) => u.id === id)?.label ?? { 'en-IN': id }, lang)
