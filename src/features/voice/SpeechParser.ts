/**
 * Deterministic parsers for spoken / typed answers (English, Hindi, Marathi, romanised mixes).
 * No AI service is used: dictionaries + regular expressions only.
 * Every extractor returns null / a "not understood" result instead of guessing.
 */
import type { LandUnit, MachineryType, Operation, Urgency } from '../../types/request'
import { VILLAGES, type VillageCenter } from '../../data/villageData'
import { addDays, parseISODate, startOfDay, toISODate, pad } from '../../utils/dateUtils'

const DEV_DIGITS = '०१२३४५६७८९'
const KN_DIGITS = '೦೧೨೩೪೫೬೭೮೯'
const BN_DIGITS = '০১২৩৪৫৬৭৮৯'
const INDIC = 'ऀ-ॿঀ-৿ಀ-೿'

export function normalizeSpeechText(input: string): string {
  if (!input) return ''
  let s = input.normalize('NFC').toLowerCase()
  s = s.replace(/[०-९]/g, (d) => String(DEV_DIGITS.indexOf(d)))
  s = s.replace(/[೦-೯]/g, (d) => String(KN_DIGITS.indexOf(d)))
  s = s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)))
  s = s.replace(/[\u200b-\u200d\ufeff]/g, '')
  s = s.replace(/['’‘]/g, '')
  s = s.replace(/[।|"“”!?;:()\[\]{}*_~`]/g, ' ')
  s = s.replace(/,(?=\D)|,$/g, ' ')
  s = s.replace(/(\d),(?=\d{3}\b)/g, '$1')
  s = s.replace(/\.(?!\d)/g, ' ')
  s = s.replace(/\s+/g, ' ').trim()
  return s
}
const tokens = (s: string) => s.split(' ').filter(Boolean)
const hasAny = (text: string, list: string[]) => list.some((k) => text.includes(k))

/* ------------------------------ yes / no ------------------------------ */
const YES = ['हो', 'होय', 'हा', 'हां', 'हाँ', 'जी', 'बरोबर', 'ठीक', 'सही', 'ಹೌದು', 'ಹೌದ', 'ಸರಿ', 'ಹೌದೆ', 'হ্যাঁ', 'হ্যা', 'হা', 'ঠিক', 'ঠিকআছে', 'জি', 'haudu', 'sari', 'hyan', 'thik', 'yes', 'yeah', 'yep', 'ok', 'okay', 'correct', 'right', 'ho', 'hoy', 'haan', 'han', 'barobar', 'sahi', 'theek', 'thik', 'confirm', 'submit']
const NO = ['नाही', 'नहीं', 'नको', 'नही', 'चूक', 'चुकीचे', 'गलत', 'no', 'ಇಲ್ಲ', 'ಬೇಡ', 'ತಪ್ಪು', 'ಅಲ್ಲ', 'না', 'নাহ', 'ভুল', 'নয়', 'থাক', 'illa', 'beda', 'nope', 'wrong', 'nahi', 'nahin', 'nako', 'incorrect', 'change']

export function extractYesNo(text: string): 'yes' | 'no' | null {
  const t = tokens(normalizeSpeechText(text))
  const y = t.some((w) => YES.includes(w))
  const n = t.some((w) => NO.includes(w))
  if (y && !n) return 'yes'
  if (n && !y) return 'no'
  return null
}

/* ------------------------------ language ------------------------------ */
export function extractLanguage(text: string): 'mr-IN' | 'hi-IN' | 'en-IN' | 'kn-IN' | 'bn-IN' | null {
  const t = normalizeSpeechText(text)
  if (hasAny(t, ['ಕನ್ನಡ', 'kannada', 'kannad', 'कन्नड'])) return 'kn-IN'
  if (hasAny(t, ['বাংলা', 'বাঙলা', 'বাংলায়', 'bengali', 'bangla', 'बंगाली', 'बांग्ला'])) return 'bn-IN'
  if (hasAny(t, ['मराठी', 'marathi', 'marathee'])) return 'mr-IN'
  if (hasAny(t, ['हिंदी', 'हिन्दी', 'hindi'])) return 'hi-IN'
  if (hasAny(t, ['इंग्रजी', 'अंग्रेजी', 'अंग्रेज़ी', 'english', 'inglish', 'इंग्लिश'])) return 'en-IN'
  return null
}

/* ------------------------------ machinery ------------------------------ */
/** Order matters: more specific machines first; "tractor" last because it is mentioned with attachments. */
const MACHINERY_KEYWORDS: [MachineryType, string[]][] = [
  ['rotavator', ['rotavator', 'rotavater', 'rotovator', 'rotary tiller', 'रोटावेटर', 'रोटावेटर', 'रोटवेटर', 'रोटावेटर', 'रोटाव्हेटर', 'रोटरी']],
  ['harvester', ['harvester', 'combine', 'harvestar', 'हार्वेस्टर', 'हार्वेस्टर', 'हारवेस्टर', 'कंबाईन', 'कम्बाइन', 'कंबाइन', 'कापणी यंत्र', 'कटाई मशीन']],
  ['sprayer', ['sprayer', 'spray pump', 'spray machine', 'स्प्रेयर', 'स्प्रे', 'फवारणी पंप', 'फवारणी यंत्र', 'फवारणी मशीन', 'फवारा', 'छिड़काव मशीन', 'sprayar']],
  ['seed_drill', ['seed drill', 'seeddrill', 'seed-drill', 'planter', 'सीड ड्रिल', 'सीडड्रिल', 'पेरणी यंत्र', 'पेरणी मशीन', 'बुवाई मशीन', 'बीज ड्रिल', 'ड्रिल']],
  ['thresher', ['thresher', 'thresher machine', 'threshing', 'थ्रेशर', 'थ्रेसर', 'मळणी यंत्र', 'मळणी मशीन', 'मळणी', 'थ्रेशिंग', 'maleni']],
  ['cultivator', ['cultivator', 'kultivator', 'कल्टीव्हेटर', 'कल्टिवेटर', 'कल्टीवेटर', 'कुळव', 'कुळवणी', 'कुलव']],
  ['water_tanker', ['water tanker', 'tanker', 'tanki', 'water tank', 'टँकर', 'टैंकर', 'टॅंकर', 'पाण्याचा टँकर', 'पानी का टैंकर', 'पानी टैंकर']],
  ['plough', ['plough', 'plow', 'nangar', 'nangar', 'नांगर', 'नाँगर', 'हल ', 'प्लाउ', 'प्लो']],
  ['tractor', ['tractor', 'tracter', 'trector', 'tractar', 'ट्रॅक्टर', 'ट्रैक्टर', 'ट्रक्टर', 'ट्रॅक्टर', 'ट्रेक्टर', 'ट्रेक्टर']],
  ['other', ['other', 'इतर', 'अन्य', 'दुसरे', 'दुसरा', 'itar', 'anya', 'something else']],
]

const MACHINERY_KN_BN: [MachineryType, string[]][] = [
  ['rotavator', ['ರೋಟಾವೇಟರ್', 'ರೋಟವೇಟರ್', 'রোটাভেটর', 'রোটাভেটার']],
  ['harvester', ['ಹಾರ್ವೆಸ್ಟರ್', 'ಕೊಯ್ಲು ಯಂತ್ರ', 'ಕಂಬೈನ್', 'হারভেস্টার', 'কম্বাইন', 'ফসল কাটার মেশিন']],
  ['sprayer', ['ಸಿಂಪರಣೆ ಯಂತ್ರ', 'ಸ್ಪ್ರೇಯರ್', 'ಸ್ಪ್ರೇ ಯಂತ್ರ', 'স্প্রেয়ার', 'স্প্রে মেশিন', 'স্প্রে পাম্প']],
  ['seed_drill', ['ಬಿತ್ತನೆ ಯಂತ್ರ', 'ಸೀಡ್ ಡ್ರಿಲ್', 'সিড ড্রিল', 'বীজ বপন যন্ত্র', 'বপন যন্ত্র']],
  ['thresher', ['ಒಕ್ಕಣೆ ಯಂತ್ರ', 'ಥ್ರೆಷರ್', 'থ্রেসার', 'মাড়াই মেশিন', 'মাড়াই']],
  ['cultivator', ['ಕಲ್ಟಿವೇಟರ್', 'ಕುಂಟೆ', 'কালটিভেটর', 'কাল্টিভেটর']],
  ['water_tanker', ['ನೀರಿನ ಟ್ಯಾಂಕರ್', 'ಟ್ಯಾಂಕರ್', 'জলের ট্যাঙ্কার', 'ট্যাঙ্কার', 'পানির ট্যাংকার']],
  ['plough', ['ನೇಗಿಲು', 'ಹಲ', 'লাঙ্গল', 'লাঙল']],
  ['tractor', ['ಟ್ರ್ಯಾಕ್ಟರ್', 'ಟ್ರಾಕ್ಟರ್', 'ಟ್ರ್ಯಾಕ್ಟರ', 'ট্র্যাক্টর', 'ট্রাক্টর', 'ট্রাক্টার']],
  ['other', ['ಇತರೆ', 'ಬೇರೆ', 'অন্যান্য', 'অন্য']],
]

export function extractMachineryType(text: string): MachineryType | null {
  const t = ' ' + normalizeSpeechText(text) + ' '
  for (const [type, words] of MACHINERY_KEYWORDS) {
    if (words.some((w) => t.includes(w.length <= 3 ? ' ' + w.trim() + ' ' : w))) return type
  }
  for (const [type, words] of MACHINERY_KN_BN) {
    if (words.some((w) => t.includes(w))) return type
  }
  return null
}

/* ------------------------------ operation ------------------------------ */
const OPERATION_KEYWORDS: [Operation, string[]][] = [
  ['land_preparation', ['land preparation', 'land prep', 'prepare land', 'preparation', 'मशागत', 'तयारी', 'खेत की तैयारी', 'सपाटीकरण', 'levelling', 'leveling', 'mashagat', 'tayari', 'jamin taiyar']],
  ['ploughing', ['plough', 'plow', 'tilling', 'tillage', 'नांगरणी', 'नांगरट', 'नांगर', 'जुताई', 'जोत', 'nangarni', 'nangrani', 'jutai', 'nangarat']],
  ['sowing', ['sowing', 'sow', 'seeding', 'planting', 'पेरणी', 'पेरायचे', 'बुवाई', 'बुआई', 'बोवाई', 'perni', 'perani', 'buvai', 'buai']],
  ['harvesting', ['harvest', 'reaping', 'cutting crop', 'threshing', 'कापणी', 'कापायचे', 'काढणी', 'कटाई', 'कापनी', 'kapni', 'kapani', 'katai', 'kadhani']],
  ['spraying', ['spray', 'pesticide', 'फवारणी', 'फवारा', 'छिड़काव', 'छिडकाव', 'दवा', 'favarni', 'fawarni', 'chhidkav', 'chidkav']],
  ['transportation', ['transport', 'carry', 'haul', 'trolley', 'वाहतूक', 'वाहतुक', 'ढुलाई', 'ढोना', 'माल वाहतूक', 'vahatuk', 'vahatook', 'dhulai']],
  ['irrigation', ['irrigation', 'irrigate', 'watering', 'water supply', 'सिंचन', 'सिंचाई', 'पाणीपुरवठा', 'पाणी देणे', 'पाणी', 'पानी', 'sinchan', 'sinchai', 'pani', 'pāṇī']],
  ['other', ['other', 'इतर', 'अन्य', 'दुसरे', 'itar', 'anya']],
]

const OPERATION_KN_BN: [Operation, string[]][] = [
  ['land_preparation', ['ಭೂಮಿ ಸಿದ್ಧತೆ', 'ಜಮೀನು ಸಿದ್ಧತೆ', 'ಹದ ಮಾಡು', 'জমি তৈরি', 'জমি প্রস্তুত']],
  ['ploughing', ['ಉಳುಮೆ', 'ಉಳು', 'ಊಳು', 'চাষ', 'চাষাবাদ', 'জমি চাষ']],
  ['sowing', ['ಬಿತ್ತನೆ', 'ಬಿತ್ತ', 'বপন', 'বোনা', 'বীজ বোনা']],
  ['harvesting', ['ಕೊಯ್ಲು', 'ಕಟಾವು', 'ফসল কাটা', 'ফসল তোলা', 'কাটা']],
  ['spraying', ['ಸಿಂಪರಣೆ', 'ಸಿಂಪಡಣೆ', 'স্প্রে', 'ছিটানো', 'কীটনাশক']],
  ['transportation', ['ಸಾಗಾಣಿಕೆ', 'ಸಾಗಾಟ', 'ಸಾರಿಗೆ', 'পরিবহন', 'বহন', 'মালবহন']],
  ['irrigation', ['ನೀರಾವರಿ', 'ನೀರು ಹಾಯಿಸು', 'সেচ', 'জল দেওয়া']],
  ['other', ['ಇತರೆ', 'ಬೇರೆ', 'অন্যান্য', 'অন্য']],
]

export function extractOperation(text: string): Operation | null {
  const t = normalizeSpeechText(text)
  for (const [op, words] of OPERATION_KEYWORDS) if (words.some((w) => t.includes(w))) return op
  for (const [op, words] of OPERATION_KN_BN) if (words.some((w) => t.includes(w))) return op
  return null
}

/* ------------------------------ number words ------------------------------ */
const NUMBER_WORDS: Record<string, number> = {
  // english
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  // marathi
  एक: 1, दोन: 2, तीन: 3, चार: 4, पाच: 5, सहा: 6, सात: 7, आठ: 8, नऊ: 9, दहा: 10, अकरा: 11, बारा: 12, पंधरा: 15, वीस: 20, तीस: 30, चाळीस: 40, पन्नास: 50,
  // hindi
  दो: 2, पांच: 5, पाँच: 5, छह: 6, छः: 6, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12, पंद्रह: 15, बीस: 20,
  // romanised
  // kannada
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9, ಹತ್ತು: 10, ಹನ್ನೊಂದು: 11, ಹನ್ನೆರಡು: 12, ಹದಿನೈದು: 15, ಇಪ್ಪತ್ತು: 20, ಮೂವತ್ತು: 30, ನಲವತ್ತು: 40, ಐವತ್ತು: 50,
  // bengali
  এক: 1, দুই: 2, দুটি: 2, তিন: 3, চার: 4, পাঁচ: 5, ছয়: 6, সাত: 7, আট: 8, নয়: 9, দশ: 10, এগারো: 11, বারো: 12, পনেরো: 15, কুড়ি: 20, বিশ: 20, ত্রিশ: 30, চল্লিশ: 40, পঞ্চাশ: 50,
  ek: 1, don: 2, teen: 3, char: 4, paach: 5, pach: 5, saha: 6, chha: 6, saat: 7, aath: 8, nau: 9, daha: 10, das: 10, panch: 5,
}
const SPECIAL_FRACTIONS: Record<string, number> = {
  दीड: 1.5, डेढ: 1.5, डेढ़: 1.5, deed: 1.5, dedh: 1.5, 'one and a half': 1.5,
  अडीच: 2.5, अढाई: 2.5, adhai: 2.5, adich: 2.5,
  साडेतीन: 3.5, साढ़ेतीन: 3.5, साडेचार: 4.5, साडेपाच: 5.5,
  ಒಂದೂವರೆ: 1.5, ಎರಡೂವರೆ: 2.5, ಮೂರೂವರೆ: 3.5, ಅರ್ಧ: 0.5,
  দেড়: 1.5, দেড: 1.5, আড়াই: 2.5, সাড়ে: 0.5, আধা: 0.5, আধ: 0.5,
  आधा: 0.5, अर्धा: 0.5, half: 0.5, adha: 0.5, ardha: 0.5,
}
const MULT: Record<string, number> = {
  हजार: 1000, हज़ार: 1000, hazar: 1000, hajar: 1000, thousand: 1000, k: 1000,
  लाख: 100000, lakh: 100000, lac: 100000, lakhs: 100000,
  ಸಾವಿರ: 1000, ಲಕ್ಷ: 100000, ನೂರು: 100, হাজার: 1000, লক্ষ: 100000, লাখ: 100000, শো: 100, একশো: 100,
  शंभर: 100, सौ: 100, hundred: 100, sau: 100,
}

/** First number found in already-normalised text (digits, decimals, words, fractions). */
function findNumber(t: string): number | null {
  for (const [k, v] of Object.entries(SPECIAL_FRACTIONS)) if (t.includes(k)) return v
  const m = /(\d+(?:\.\d+)?)\s*(k)?\b/.exec(t)
  if (m) return Number(m[1])
  for (const w of tokens(t)) if (w in NUMBER_WORDS) return NUMBER_WORDS[w]
  return null
}

/* ------------------------------ land ------------------------------ */
export function extractLandUnit(text: string): LandUnit | null {
  const t = tokens(normalizeSpeechText(text).replace(/(\d)([a-zऀ-ॿঀ-৿ಀ-೿])/g, '$1 $2'))
  const acre = ['ಎಕರೆ', 'ಎಕರೆಯ', 'একর', 'acre', 'acres', 'एकर', 'एकड़', 'एकड', 'ekar', 'ekad', 'akar', 'acer']
  const hect = ['ಹೆಕ್ಟೇರ್', 'ಹೆಕ್ಟರ್', 'হেক্টর', 'হেক্টার', 'hectare', 'hectares', 'hector', 'hectar', 'हेक्टर', 'हेक्टेअर', 'हेक्टेयर', 'हेक्टर्स', 'hektar', 'ha']
  const a = t.some((w) => acre.includes(w))
  const h = t.some((w) => hect.includes(w))
  if (a && !h) return 'acre'
  if (h && !a) return 'hectare'
  return null
}

export function extractLandArea(text: string): number | null {
  const norm = normalizeSpeechText(text).replace(/(\d)([a-zऀ-ॿঀ-৿ಀ-೿])/g, '$1 $2')
  // "N acre" – avoid "एकर" being read as the number "एक"
  const m = /(\d+(?:\.\d+)?)/.exec(norm)
  if (m) {
    const n = Number(m[1])
    if (/(one|एक|ek)\s+(and\s+a\s+)?half|साडे|डेढ|दीड|ಒಂದೂವರೆ|দেড়/.test(norm) && n === 1) return 1.5
    if (/\band\s+a\s+half\b|\band\s+half\b/.test(norm)) return n + 0.5
    return n
  }
  for (const [k, v] of Object.entries(SPECIAL_FRACTIONS)) if (norm.includes(k)) return v
  const toks = tokens(norm)
  for (let i = 0; i < toks.length; i++) {
    if (toks[i] in NUMBER_WORDS) {
      // number word directly followed by a unit, or standalone
      let n = NUMBER_WORDS[toks[i]]
      if (toks[i + 1] === 'point' && toks[i + 2] in NUMBER_WORDS) n = Number(`${n}.${NUMBER_WORDS[toks[i + 2]]}`)
      if (toks[i + 1] === 'and' && toks[i + 2] === 'a' && toks[i + 3] === 'half') n += 0.5
      return n
    }
  }
  return null
}

export type LandResult =
  | { status: 'ok'; area: number; unit: LandUnit }
  | { status: 'needs_unit'; area: number }
  | { status: 'needs_area'; unit: LandUnit }
  | { status: 'invalid'; reason: 'not_positive' | 'too_large' | 'not_understood' }

export const MAX_AREA = { acre: 500, hectare: 200 }

export function parseLand(text: string, knownArea?: number | null, knownUnit?: LandUnit | null): LandResult {
  const unit = extractLandUnit(text) ?? knownUnit ?? null
  let area = extractLandArea(text)
  if (area === null && knownArea != null) area = knownArea
  if (area === null) return unit ? { status: 'needs_area', unit } : { status: 'invalid', reason: 'not_understood' }
  if (!(area > 0)) return { status: 'invalid', reason: 'not_positive' }
  if (!unit) return { status: area > MAX_AREA.acre ? 'invalid' : 'needs_unit', ...(area > MAX_AREA.acre ? { reason: 'too_large' as const } : { area }) } as LandResult
  if (area > MAX_AREA[unit]) return { status: 'invalid', reason: 'too_large' }
  return { status: 'ok', area, unit }
}

/* ------------------------------ date ------------------------------ */
const MONTHS: Record<string, number> = {
  january: 1, jan: 1, जानेवारी: 1, जनवरी: 1,
  february: 2, feb: 2, फेब्रुवारी: 2, फरवरी: 2,
  march: 3, mar: 3, मार्च: 3,
  april: 4, apr: 4, एप्रिल: 4, अप्रैल: 4,
  may: 5, मे: 5, मई: 5,
  june: 6, jun: 6, जून: 6,
  july: 7, jul: 7, जुलै: 7, जुलाई: 7,
  august: 8, aug: 8, ऑगस्ट: 8, अगस्त: 8,
  september: 9, sep: 9, sept: 9, सप्टेंबर: 9, सितंबर: 9, सितम्बर: 9,
  october: 10, oct: 10, ऑक्टोबर: 10, अक्टूबर: 10,
  november: 11, nov: 11, नोव्हेंबर: 11, नवंबर: 11, नवम्बर: 11,
  ಜನವರಿ: 1, ಫೆಬ್ರವರಿ: 2, ಮಾರ್ಚ್: 3, ಏಪ್ರಿಲ್: 4, ಮೇ: 5, ಜೂನ್: 6, ಜುಲೈ: 7, ಆಗಸ್ಟ್: 8, ಸೆಪ್ಟೆಂಬರ್: 9, ಅಕ್ಟೋಬರ್: 10, ನವೆಂಬರ್: 11, ಡಿಸೆಂಬರ್: 12,
  জানুয়ারি: 1, ফেব্রুয়ারি: 2, মার্চ: 3, এপ্রিল: 4, মে: 5, জুন: 6, জুলাই: 7, আগস্ট: 8, সেপ্টেম্বর: 9, অক্টোবর: 10, নভেম্বর: 11, ডিসেম্বর: 12,
  december: 12, dec: 12, डिसेंबर: 12, दिसंबर: 12, दिसम्बर: 12,
}

export type DateResult =
  | { status: 'ok'; iso: string; note: 'within_few_days' | null }
  | { status: 'ambiguous'; reason: 'no_month' | 'vague' }
  | { status: 'invalid'; reason: 'past' | 'too_far' | 'not_understood' }

const RANGE_MAX_DAYS = 365

function finalize(d: Date, now: Date, note: 'within_few_days' | null = null): DateResult {
  const today = startOfDay(now)
  if (d.getTime() < today.getTime()) return { status: 'invalid', reason: 'past' }
  if (d.getTime() > addDays(today, RANGE_MAX_DAYS).getTime()) return { status: 'invalid', reason: 'too_far' }
  return { status: 'ok', iso: toISODate(d), note }
}

export function extractRequiredDate(text: string, now: Date = new Date()): DateResult {
  const t = normalizeSpeechText(text)
  if (!t) return { status: 'invalid', reason: 'not_understood' }
  const today = startOfDay(now)

  // ISO date
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t)
  if (iso) {
    const d = parseISODate(`${iso[1]}-${pad(+iso[2])}-${pad(+iso[3])}`)
    return d ? finalize(d, now) : { status: 'invalid', reason: 'not_understood' }
  }

  // Kannada / Bengali relative days (token match so short words are not found inside others)
  {
    const tk = tokens(t)
    if (tk.some((w) => ['ನಾಡಿದ್ದು', 'পরশু'].includes(w))) return finalize(addDays(today, 2), now)
    if (tk.some((w) => ['ನಾಳೆ', 'ನಾಳೆಯ', 'কাল', 'আগামীকাল'].includes(w))) return finalize(addDays(today, 1), now)
    if (tk.some((w) => ['ಇಂದು', 'ಇವತ್ತು', 'ಈಗ', 'আজ', 'আজকে'].includes(w))) return finalize(today, now)
    if (hasAny(t, ['ಕೆಲವು ದಿನ', 'ಕೆಲ ದಿನ', 'কয়েক দিন', 'কয়েকদিন'])) return finalize(addDays(today, 3), now, 'within_few_days')
    const kd = /(\d+)\s*(?:ದಿನದಲ್ಲಿ|ದಿನಗಳಲ್ಲಿ|দিনের মধ্যে|দিনে)/.exec(t)
    if (kd && +kd[1] <= RANGE_MAX_DAYS) return finalize(addDays(today, +kd[1]), now, 'within_few_days')
  }
  // day after tomorrow must be checked before tomorrow
  if (hasAny(t, ['day after tomorrow', 'परवा', 'परसों', 'parso', 'parva'])) return finalize(addDays(today, 2), now)
  if (hasAny(t, ['tomorrow', 'उद्या', 'उद्याला', 'कल', 'udya', 'udyala', 'kal ', 'tomorow'])) return finalize(addDays(today, 1), now)
  if (/\bkal\b/.test(t)) return finalize(addDays(today, 1), now)
  if (hasAny(t, ['today', 'आज', 'आजच', 'aaj', 'aajach', 'ajach'])) return finalize(today, now)

  // in N days
  const inDays = /(?:in|after|within)\s+(\d+)\s+days?|(\d+)\s*(?:दिवसांत|दिवसात|दिन में|दिनों में|दिवसांनी|दिनांत|din mein|divsat)/.exec(t)
  if (inDays) {
    const n = Number(inDays[1] ?? inDays[2])
    if (n >= 0 && n <= RANGE_MAX_DAYS) return finalize(addDays(today, n), now, /within|दिवसांत|दिवसात|में/.test(inDays[0]) ? 'within_few_days' : null)
  }
  if (hasAny(t, ['few days', 'couple of days', 'next few days', 'काही दिवस', 'काही दिवसांत', 'कुछ दिन', 'दोन तीन दिवस', 'थोड़े दिन', 'kuch din', 'kahi divas'])) {
    return finalize(addDays(today, 3), now, 'within_few_days')
  }
  if (hasAny(t, ['next week', 'पुढच्या आठवड्यात', 'अगले हफ्ते', 'next week'])) return finalize(addDays(today, 7), now, 'within_few_days')

  // specific date: "20 december", "december 20", "20/12", "20-12-2026", "20 डिसेंबर"
  const num = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\s*[\/\-.]\s*(\d{2,4}))?/.exec(t)
  let day: number | null = null
  let month: number | null = null
  let year: number | null = null
  if (num) {
    day = +num[1]; month = +num[2]
    if (num[3]) year = num[3].length === 2 ? 2000 + +num[3] : +num[3]
  } else {
    for (const w of tokens(t)) {
      const key = w.replace(/(ला|चा|ची|चे|को|तारखेला|तारीख|ರಂದು|ರ|এর|র)$/u, '')
      if (key in MONTHS) month = MONTHS[key]
      else if (w in MONTHS) month = MONTHS[w]
    }
    const dayM = /(?:^|\s)(\d{1,2})(?:st|nd|rd|th|ला|तारखेला|तारीख|ರಂದು|ತಾರೀಖು|তারিখ|তারিখে)?(?:\s|$)/.exec(t)
    if (dayM) day = +dayM[1]
    const yM = /\b(20\d{2})\b/.exec(t)
    if (yM) year = +yM[1]
    if (month !== null && day === null) return { status: 'ambiguous', reason: 'vague' }
    if (month === null && day !== null && !/\bdays?\b|दिवस|दिन|ದಿನ|দিন/.test(t)) return { status: 'ambiguous', reason: 'no_month' }
  }
  if (day !== null && month !== null) {
    const attempt = (y: number) => {
      const d = new Date(y, month! - 1, day!)
      return d.getMonth() === month! - 1 && d.getDate() === day! ? d : null
    }
    if (year) {
      const d = attempt(year)
      return d ? finalize(d, now) : { status: 'invalid', reason: 'not_understood' }
    }
    const d1 = attempt(today.getFullYear())
    if (!d1) return { status: 'invalid', reason: 'not_understood' }
    if (d1.getTime() >= today.getTime()) return finalize(d1, now)
    // date already passed this year: only roll to next year if it is reasonably near
    const d2 = attempt(today.getFullYear() + 1)
    if (d2 && d2.getTime() - today.getTime() <= 200 * 86400000) return finalize(d2, now)
    return { status: 'invalid', reason: 'past' }
  }
  return { status: 'invalid', reason: 'not_understood' }
}

/* ------------------------------ urgency ------------------------------ */
export function extractUrgency(text: string): Urgency | null {
  const t = normalizeSpeechText(text)
  if (!t) return null
  if (hasAny(t, ['ತುರ್ತುಪರಿಸ್ಥಿತಿ', 'ಅತ್ಯಂತ ತುರ್ತು', 'ಎಮರ್ಜೆನ್ಸಿ', 'জরুরি অবস্থা', 'খুব জরুরি', 'এমারজেন্সি', 'ইমার্জেন্সি'])) return 'emergency'
  if (hasAny(t, ['ತುರ್ತು ಇಲ್ಲ', 'ಅವಸರವಿಲ್ಲ', 'ಸಾಮಾನ್ಯ', 'তাড়া নেই', 'জরুরি না', 'জরুরি নয়', 'স্বাভাবিক', 'সাধারণ'])) return 'normal'
  if (hasAny(t, ['ತುರ್ತು', 'ಅವಸರ', 'ಬೇಗ', 'জরুরি', 'তাড়াতাড়ি', 'দ্রুত'])) return 'high'
  if (hasAny(t, ['emergency', 'आणीबाणी', 'इमर्जन्सी', 'इमरजेंसी', 'इमरजन्सी', 'आपातकाल', 'आपातकालीन', 'very urgent', 'extremely urgent', 'अत्यंत', 'खूप तातडी', 'बहुत जरूरी', 'बहुत जल्दी', 'immediately', 'right now', 'अभी चाहिए', 'आत्ताच'])) return 'emergency'
  if (hasAny(t, ['not urgent', 'no hurry', 'not in a hurry', 'normal', 'सामान्य', 'नॉर्मल', 'साधारण', 'घाई नाही', 'काही घाई नाही', 'जल्दी नहीं', 'जल्दी नही', 'जरूरी नहीं', 'कोई जल्दी नहीं', 'नाही तातडी', 'तातडी नाही', 'ghai nahi', 'regular'])) return 'normal'
  if (hasAny(t, ['urgent', 'high', 'asap', 'quickly', 'soon', 'तातडी', 'तातडीचे', 'तातडीची', 'तातडीने', 'लवकर', 'अर्जंट', 'अर्जेंट', 'जल्दी', 'जरूरी', 'ज़रूरी', 'तुरंत', 'tatadi', 'tatdi', 'jaldi', 'jaruri', 'lavkar'])) return 'high'
  return null
}

/* ------------------------------ budget ------------------------------ */
export type BudgetResult =
  | { status: 'ok'; amount: number }
  | { status: 'skip' }
  | { status: 'invalid'; reason: 'not_positive' | 'too_large' | 'not_understood' }

const SKIP_WORDS = ['ಗೊತ್ತಿಲ್ಲ', 'ಗೊತ್ತಿಲ', 'ಬಿಡಿ', 'ಬೇಡ', 'জানি না', 'জানিনা', 'বাদ দিন', 'বাদ', 'থাক', 'skip', "don't know", 'dont know', 'do not know', 'not decided', 'no idea', 'not sure', 'later', 'माहित नाही', 'माहीत नाही', 'माहिती नाही', 'ठरलेले नाही', 'ठरले नाही', 'ठरवले नाही', 'ठरवलेले नाही', 'अजून ठरले नाही', 'पता नहीं', 'पता नही', 'तय नहीं', 'तय नही', 'नको', 'स्किप', 'छोड़', 'छोड', 'mahit nahi', 'mahiti nahi', 'pata nahi', 'tay nahi', 'thartale nahi', 'nahi pata']
export const MAX_BUDGET = 5_000_000

export function extractBudget(text: string): BudgetResult {
  const t = normalizeSpeechText(text)
  if (!t) return { status: 'invalid', reason: 'not_understood' }
  if (SKIP_WORDS.some((w) => t.includes(w))) return { status: 'skip' }
  let base: number | null = null
  const dm = /(\d+(?:\.\d+)?)\s*(k\b)?/.exec(t)
  if (dm) base = Number(dm[1]) * (dm[2] ? 1000 : 1)
  else {
    const frac = Object.entries(SPECIAL_FRACTIONS).find(([k]) => t.includes(k))
    const tk = tokens(t)
    const word = tk.find((w) => w in NUMBER_WORDS)
    if (frac) base = frac[1]
    else if (word) base = NUMBER_WORDS[word]
  }
  if (base === null) {
    // bare multiplier e.g. "हजार"
    const m = tokens(t).find((w) => w in MULT)
    if (m) base = 1
    else return { status: 'invalid', reason: 'not_understood' }
  }
  let amount = base
  for (const w of tokens(t.replace(/(\d)([a-zऀ-ॿঀ-৿ಀ-೿])/g, '$1 $2'))) if (w in MULT && w !== 'k') { amount = base * MULT[w]; break }
  if (!(amount > 0)) return { status: 'invalid', reason: 'not_positive' }
  if (amount > MAX_BUDGET) return { status: 'invalid', reason: 'too_large' }
  return { status: 'ok', amount: Math.round(amount) }
}

/* ------------------------------ village ------------------------------ */
const VILLAGE_FILLER = ['ನನ್ನ ಊರು', 'ನನ್ನ ಗ್ರಾಮ', 'ಊರು', 'ಗ್ರಾಮ', 'ಇದೆ', 'ಆಗಿದೆ', 'ಹೆಸರು', 'ನನ್ನ', 'আমার গ্রাম', 'আমার', 'গ্রাম', 'হল', 'হলো', 'থেকে', 'my village is', 'my village', 'village', 'i am from', 'i live in', 'from', 'in', 'is', 'near', 'माझे गाव', 'माझं गाव', 'माझे', 'माझा', 'गाव', 'गांव', 'मी', 'येथे', 'इथे', 'मधून', 'मध्ये', 'आहे', 'आहेत', 'मेरा गांव', 'मेरा गाँव', 'मेरा', 'मेरे', 'से', 'में', 'है', 'हूं', 'हूँ', 'mera', 'gaon', 'gav', 'majhe', 'maze', 'aahe', 'ahe', 'mi', 'the', 'of', 'at', 'ta', 'tal', 'taluka', 'तालुका', 'ता', 'मु', 'पो', 'मु.पो']

export type VillageResult =
  | { status: 'matched'; village: VillageCenter }
  | { status: 'unmatched'; raw: string }
  | { status: 'invalid' }

function lev(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}

export function extractVillage(text: string): VillageResult {
  const t = normalizeSpeechText(text)
  if (!t) return { status: 'invalid' }
  let best: { v: VillageCenter; len: number } | null = null
  for (const v of VILLAGES) {
    for (const a of v.aliases) {
      const al = a.toLowerCase()
      if (t.includes(al) && (!best || al.length > best.len)) best = { v, len: al.length }
    }
  }
  if (best) return { status: 'matched', village: best.v }
  // light typo tolerance for romanised answers (edit distance 1 on single Latin tokens)
  for (const w of tokens(t)) {
    if (!/^[a-z]{5,}$/.test(w)) continue
    for (const v of VILLAGES) for (const a of v.aliases) if (/^[a-z]+$/.test(a) && a.length >= 5 && lev(w, a) <= 1) return { status: 'matched', village: v }
  }
  // unknown village: keep what the farmer said (filler removed), never swap it silently
  let cleaned = ' ' + t + ' '
  for (const f of [...VILLAGE_FILLER].sort((a, b) => b.length - a.length)) cleaned = cleaned.split(` ${f} `).join(' ')
  cleaned = cleaned.replace(/\s+/g, ' ').trim()
  if (cleaned.length < 2 || cleaned.length > 60 || /\d/.test(cleaned)) return { status: 'invalid' }
  const raw = cleaned.replace(/\b[a-z]/g, (c) => c.toUpperCase())
  return { status: 'unmatched', raw }
}

/* ------------------------------ farmer name ------------------------------ */
export type NameResult = { status: 'ok'; name: string } | { status: 'skip' } | { status: 'invalid' }
const NAME_FILLER = ['ನನ್ನ ಹೆಸರು', 'ನನ್ನ', 'ಹೆಸರು', 'ಆಗಿದೆ', 'আমার নাম', 'আমার', 'নাম', 'হলো', 'হল', 'my name is', 'i am', 'im', 'this is', 'name', 'माझे नाव', 'माझं नाव', 'माझे', 'नाव', 'मेरा नाम', 'मेरा', 'नाम', 'आहे', 'है', 'मी', 'majhe', 'maze', 'naav', 'nav', 'mera', 'naam', 'hai', 'aahe']
const NAME_SKIP = ['ಬೇಡ', 'ಬಿಡಿ', 'ಇಲ್ಲ', 'থাক', 'বাদ দিন', 'বাদ', 'না', 'skip', 'no name', 'not needed', 'नको', 'नाही सांगायचे', 'नहीं बताना', 'नहीं', 'नाही', 'no', 'स्किप', 'छोड़']

export function extractName(text: string): NameResult {
  const t = normalizeSpeechText(text)
  if (!t) return { status: 'invalid' }
  if (NAME_SKIP.some((w) => t === w || t.includes(w)) && !/[a-zऀ-ॿঀ-৿ಀ-೿]{3,}\s+[a-zऀ-ॿঀ-৿ಀ-೿]{3,}/.test(t.replace(/नाही|नहीं|नको|ಬೇಡ|ಇಲ್ಲ|থাক|না/g, ''))) return { status: 'skip' }
  let c = ' ' + t + ' '
  for (const f of [...NAME_FILLER].sort((a, b) => b.length - a.length)) c = c.split(` ${f} `).join(' ')
  c = c.replace(/\s+/g, ' ').trim()
  if (c.length < 2 || c.length > 60 || /\d/.test(c)) return { status: 'invalid' }
  return { status: 'ok', name: c.replace(/\b[a-z]/g, (x) => x.toUpperCase()) }
}

/* ------------------------------ field selector for corrections ------------------------------ */
export type FieldKey = 'village' | 'machineryType' | 'operation' | 'land' | 'requiredDate' | 'urgency' | 'budgetAmount' | 'farmerName'
export function extractFieldToEdit(text: string): FieldKey | null {
  const t = normalizeSpeechText(text)
  const map: [FieldKey, string[]][] = [
    ['village', ['ಊರು', 'ಗ್ರಾಮ', 'গ্রাম', 'village', 'गाव', 'गांव', 'gav', 'gaon']],
    ['machineryType', ['ಯಂತ್ರ', 'যন্ত্র', 'machine', 'tractor', 'यंत्र', 'मशीन', 'machinery', 'ट्रॅक्टर', 'ट्रैक्टर', 'yantra']],
    ['operation', ['ಕೆಲಸ', 'কাজ', 'operation', 'work', 'काम', 'कार्य', 'kaam', 'kam']],
    ['land', ['ಜಮೀನು', 'ಭೂಮಿ', 'জমি', 'land', 'area', 'acre', 'जमीन', 'जमिन', 'क्षेत्र', 'एकर', 'zameen', 'jamin']],
    ['requiredDate', ['ದಿನಾಂಕ', 'ಯಾವಾಗ', 'তারিখ', 'কবে', 'date', 'when', 'तारीख', 'दिनांक', 'कधी', 'कब', 'tarikh', 'kadhi']],
    ['urgency', ['ತುರ್ತು', 'জরুরি', 'urgency', 'urgent', 'तातडी', 'जरूरी', 'priority', 'tatadi']],
    ['budgetAmount', ['ಬಜೆಟ್', 'ಬೆಲೆ', 'বাজেট', 'দাম', 'budget', 'price', 'बजेट', 'किंमत', 'खर्च', 'kimmat']],
    ['farmerName', ['ಹೆಸರು', 'নাম', 'name', 'नाव', 'नाम', 'naav', 'naam']],
  ]
  for (const [k, words] of map) if (words.some((w) => t.includes(w))) return k
  return null
}
