import { describe, it, expect } from 'vitest'
import { answer, start, toRequestInput, type Turn } from './ConversationEngine'
import { AREA, CTX } from '../../test/fixtures'
import { extractLanguage, extractYesNo, normalizeSpeechText, extractLandArea, extractBudget, extractRequiredDate } from './SpeechParser'
import { PROMPTS } from './SpeechPrompts'
import type { Language } from '../../types/request'

const NOW = new Date(2026, 11, 17, 10, 0, 0)
function run(lang: Language, answers: string[]): Turn {
  let t = start(lang, AREA)
  for (const a of answers) t = answer(t.session, a, NOW, CTX)
  return t
}

describe('Kannada and Bengali', () => {
  it('every language has the same prompt fields', () => {
    const keys = Object.keys(PROMPTS['en-IN']).sort()
    for (const l of ['kn-IN', 'bn-IN'] as const) expect(Object.keys(PROMPTS[l]!).sort()).toEqual(keys)
  })
  it('detects the language by name', () => {
    expect(extractLanguage('ಕನ್ನಡ')).toBe('kn-IN')
    expect(extractLanguage('বাংলা')).toBe('bn-IN')
    expect(extractLanguage('Kannada please')).toBe('kn-IN')
    expect(extractLanguage('bengali')).toBe('bn-IN')
  })
  it('converts Kannada and Bengali digits', () => {
    expect(normalizeSpeechText('೨೦ ಡಿಸೆಂಬರ್')).toBe('20 ಡಿಸೆಂಬರ್')
    expect(normalizeSpeechText('২০')).toBe('20')
  })
  it('yes / no', () => {
    expect(extractYesNo('ಹೌದು')).toBe('yes')
    expect(extractYesNo('ಇಲ್ಲ')).toBe('no')
    expect(extractYesNo('হ্যাঁ')).toBe('yes')
    expect(extractYesNo('না')).toBe('no')
  })
  it('numbers, budget and dates', () => {
    expect(extractLandArea('ಎರಡು ಎಕರೆ')).toBe(2)
    expect(extractLandArea('দেড় একর')).toBe(1.5)
    expect(extractBudget('ಐದು ಸಾವಿರ')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('পাঁচ হাজার')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('ಗೊತ್ತಿಲ್ಲ')).toEqual({ status: 'skip' })
    expect(extractBudget('জানি না')).toEqual({ status: 'skip' })
    expect(extractRequiredDate('ನಾಳೆ', NOW)).toMatchObject({ status: 'ok', iso: '2026-12-18' })
    expect(extractRequiredDate('কাল', NOW)).toMatchObject({ status: 'ok', iso: '2026-12-18' })
    expect(extractRequiredDate('20 ಡಿಸೆಂಬರ್', NOW)).toMatchObject({ status: 'ok', iso: '2026-12-20' })
    expect(extractRequiredDate('২০ ডিসেম্বর', NOW)).toMatchObject({ status: 'ok', iso: '2026-12-20' })
  })
  it('a village spoken in Kannada/Bengali script is NOT silently matched by the offline parser (Gemini or the list handles it)', () => {
    expect(run('kn-IN', ['ಜುನ್ನರ್']).step).toBe('villageConfirm')
    expect(run('bn-IN', ['জুন্নার']).step).toBe('villageConfirm')
  })
  it('Kannada flow reaches confirmation then ready', () => {
    const t = run('kn-IN', ['Junnar', 'ಟ್ರ್ಯಾಕ್ಟರ್ ಬೇಕು', 'ಉಳುಮೆ', 'ಎರಡು ಎಕರೆ', 'ನಾಳೆ', 'ತುರ್ತು', 'ಗೊತ್ತಿಲ್ಲ', 'ಬೇಡ'])
    expect(t.kind).toBe('confirm')
    expect(t.session.language).toBe('kn-IN')
    expect(t.say).toContain('ಸರಿಯೇ')
    const r = answer(t.session, 'ಹೌದು', NOW)
    expect(r.kind).toBe('ready')
    expect(toRequestInput(r.session)).toMatchObject({ village: 'Junnar', villageMatched: true, machineryType: 'tractor', operation: 'ploughing', landArea: 2, landUnit: 'acre', urgency: 'high', budgetAmount: null, farmerName: null, language: 'kn-IN' })
  })
  it('Bengali flow reaches confirmation then ready', () => {
    const t = run('bn-IN', ['Junnar', 'ট্র্যাক্টর দরকার', 'চাষ', 'দেড় একর', 'কাল', 'জরুরি', 'জানি না', 'থাক'])
    expect(t.kind).toBe('confirm')
    expect(t.session.language).toBe('bn-IN')
    const r = answer(t.session, 'হ্যাঁ', NOW)
    expect(r.kind).toBe('ready')
    expect(toRequestInput(r.session)).toMatchObject({ village: 'Junnar', machineryType: 'tractor', operation: 'ploughing', landArea: 1.5, landUnit: 'acre', urgency: 'high', language: 'bn-IN' })
  })
})
