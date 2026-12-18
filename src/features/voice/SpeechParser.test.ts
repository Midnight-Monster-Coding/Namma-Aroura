import { describe, it, expect } from 'vitest'
import {
  normalizeSpeechText, extractMachineryType, extractOperation, extractLandArea, extractLandUnit, parseLand,
  extractRequiredDate, extractUrgency, extractBudget, extractVillage, extractYesNo, extractName, extractLanguage,
} from './SpeechParser'

const NOW = new Date(2026, 11, 17, 10, 0, 0) // 17 Dec 2026 local

describe('normalizeSpeechText', () => {
  it('lowercases, strips punctuation and converts Devanagari digits', () => {
    expect(normalizeSpeechText('  Tractor, PAHIJE!  ')).toBe('tractor pahije')
    expect(normalizeSpeechText('२.५ एकर।')).toBe('2.5 एकर')
    expect(normalizeSpeechText('5,000 rupees')).toBe('5000 rupees')
  })
})

describe('extractMachineryType', () => {
  it.each([
    ['I need a tractor.', 'tractor'], ['Tractor pahije.', 'tractor'], ['ट्रॅक्टर पाहिजे.', 'tractor'],
    ['Mala tractor hava aahe.', 'tractor'], ['मला रोटावेटर हवा', 'rotavator'], ['harvester chahiye', 'harvester'],
    ['फवारणी यंत्र हवे', 'sprayer'], ['seed drill', 'seed_drill'], ['मळणी यंत्र', 'thresher'],
    ['water tanker', 'water_tanker'], ['इतर', 'other'], ['tractor with rotavator', 'rotavator'],
  ])('%s -> %s', (t, e) => expect(extractMachineryType(t)).toBe(e))
  it('returns null for unrelated speech', () => expect(extractMachineryType('what is the weather')).toBeNull())
})

describe('extractOperation', () => {
  it.each([
    ['ploughing', 'ploughing'], ['नांगरणी करायची आहे', 'ploughing'], ['पेरणी', 'sowing'], ['कापणी', 'harvesting'],
    ['फवारणी', 'spraying'], ['मशागत', 'land_preparation'], ['वाहतूक', 'transportation'], ['सिंचन', 'irrigation'], ['jutai', 'ploughing'],
  ])('%s -> %s', (t, e) => expect(extractOperation(t)).toBe(e))
  it('null when unrelated', () => expect(extractOperation('hello there')).toBeNull())
})

describe('land area and unit', () => {
  it('parses numbers with units', () => {
    expect(parseLand('1 acre')).toEqual({ status: 'ok', area: 1, unit: 'acre' })
    expect(parseLand('2.5 acres')).toEqual({ status: 'ok', area: 2.5, unit: 'acre' })
    expect(parseLand('1 hectare')).toEqual({ status: 'ok', area: 1, unit: 'hectare' })
    expect(parseLand('0.5 hectare')).toEqual({ status: 'ok', area: 0.5, unit: 'hectare' })
    expect(parseLand('दोन एकर')).toEqual({ status: 'ok', area: 2, unit: 'acre' })
    expect(parseLand('१.५ एकर')).toEqual({ status: 'ok', area: 1.5, unit: 'acre' })
    expect(parseLand('दीड एकर')).toEqual({ status: 'ok', area: 1.5, unit: 'acre' })
    expect(parseLand('अडीच हेक्टर')).toEqual({ status: 'ok', area: 2.5, unit: 'hectare' })
    expect(parseLand('एक एकर')).toEqual({ status: 'ok', area: 1, unit: 'acre' })
  })
  it('never guesses a missing unit', () => {
    expect(parseLand('2')).toEqual({ status: 'needs_unit', area: 2 })
    expect(parseLand('acre')).toEqual({ status: 'needs_area', unit: 'acre' })
    expect(parseLand('hello')).toEqual({ status: 'invalid', reason: 'not_understood' })
  })
  it('combines pending area with a later unit', () => {
    expect(parseLand('acre', 2, null)).toEqual({ status: 'ok', area: 2, unit: 'acre' })
    expect(parseLand('hectare', 2, null)).toEqual({ status: 'ok', area: 2, unit: 'hectare' })
  })
  it('validates range', () => {
    expect(parseLand('0 acre')).toMatchObject({ status: 'invalid', reason: 'not_positive' })
    expect(parseLand('9000 acres')).toMatchObject({ status: 'invalid', reason: 'too_large' })
  })
  it('low-level extractors', () => {
    expect(extractLandArea('3 acre')).toBe(3)
    expect(extractLandUnit('एकर')).toBe('acre')
    expect(extractLandUnit('3 hectare')).toBe('hectare')
    expect(extractLandUnit('3')).toBeNull()
  })
})

describe('extractRequiredDate', () => {
  it('relative dates use the supplied local date', () => {
    expect(extractRequiredDate('today', NOW)).toEqual({ status: 'ok', iso: '2026-12-17', note: null })
    expect(extractRequiredDate('उद्या', NOW)).toEqual({ status: 'ok', iso: '2026-12-18', note: null })
    expect(extractRequiredDate('tomorrow please', NOW)).toEqual({ status: 'ok', iso: '2026-12-18', note: null })
    expect(extractRequiredDate('आज', NOW)).toMatchObject({ iso: '2026-12-17' })
    expect(extractRequiredDate('day after tomorrow', NOW)).toMatchObject({ iso: '2026-12-19' })
    expect(extractRequiredDate('परवा', NOW)).toMatchObject({ iso: '2026-12-19' })
  })
  it('few days is flagged as a window, not an exact date', () => {
    expect(extractRequiredDate('in a few days', NOW)).toEqual({ status: 'ok', iso: '2026-12-20', note: 'within_few_days' })
    expect(extractRequiredDate('काही दिवसांत', NOW)).toMatchObject({ note: 'within_few_days' })
  })
  it('specific dates', () => {
    expect(extractRequiredDate('20 December', NOW)).toMatchObject({ iso: '2026-12-20' })
    expect(extractRequiredDate('२० डिसेंबर', NOW)).toMatchObject({ iso: '2026-12-20' })
    expect(extractRequiredDate('20/12', NOW)).toMatchObject({ iso: '2026-12-20' })
    expect(extractRequiredDate('5 january', NOW)).toMatchObject({ iso: '2027-01-05' })
    expect(extractRequiredDate('2026-12-25', NOW)).toMatchObject({ iso: '2026-12-25' })
  })
  it('ambiguous / invalid', () => {
    expect(extractRequiredDate('20', NOW)).toMatchObject({ status: 'ambiguous' })
    expect(extractRequiredDate('10 december', NOW)).toMatchObject({ status: 'invalid', reason: 'past' })
    expect(extractRequiredDate('blah', NOW)).toMatchObject({ status: 'invalid' })
    expect(extractRequiredDate('31 february', NOW)).toMatchObject({ status: 'invalid' })
  })
})

describe('extractUrgency', () => {
  it.each([
    ['normal', 'normal'], ['not urgent', 'normal'], ['काही घाई नाही', 'normal'], ['urgent', 'high'], ['तातडीची', 'high'],
    ['जरूरी है', 'high'], ['emergency', 'emergency'], ['आणीबाणी', 'emergency'], ['very urgent', 'emergency'],
  ])('%s -> %s', (t, e) => expect(extractUrgency(t)).toBe(e))
  it('null if unclear', () => expect(extractUrgency('maybe')).toBeNull())
})

describe('extractBudget', () => {
  it('amounts', () => {
    expect(extractBudget('5000 rupees')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('५ हजार')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('पाच हजार रुपये')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('2 lakh')).toEqual({ status: 'ok', amount: 200000 })
    expect(extractBudget('5k')).toEqual({ status: 'ok', amount: 5000 })
    expect(extractBudget('1,500')).toEqual({ status: 'ok', amount: 1500 })
  })
  it('skip phrases', () => {
    for (const t of ["I don't know", 'not decided', 'skip', 'माहित नाही', 'पता नहीं', 'ठरलेले नाही']) expect(extractBudget(t)).toEqual({ status: 'skip' })
  })
  it('invalid', () => {
    expect(extractBudget('banana')).toMatchObject({ status: 'invalid' })
    expect(extractBudget('0')).toMatchObject({ status: 'invalid', reason: 'not_positive' })
    expect(extractBudget('99999999')).toMatchObject({ status: 'invalid', reason: 'too_large' })
  })
})

describe('extractVillage', () => {
  it('matches known villages in several scripts', () => {
    expect(extractVillage('जुन्नर')).toMatchObject({ status: 'matched', village: { name: 'Junnar' } })
    expect(extractVillage('माझे गाव नारायणगाव आहे')).toMatchObject({ status: 'matched', village: { name: 'Narayangaon' } })
    expect(extractVillage('I am from Otur')).toMatchObject({ status: 'matched', village: { name: 'Otur' } })
    expect(extractVillage('alephata')).toMatchObject({ village: { name: 'Alephata' } })
  })
  it('keeps unknown villages as spoken instead of replacing them', () => {
    expect(extractVillage('माझे गाव शिवनेरीवाडी आहे')).toEqual({ status: 'unmatched', raw: 'शिवनेरीवाडी' })
    expect(extractVillage('my village is Kalamwadi')).toEqual({ status: 'unmatched', raw: 'Kalamwadi' })
  })
  it('rejects empty/numeric', () => {
    expect(extractVillage('')).toEqual({ status: 'invalid' })
    expect(extractVillage('12345')).toEqual({ status: 'invalid' })
  })
})

describe('misc', () => {
  it('yes/no', () => {
    expect(extractYesNo('हो')).toBe('yes'); expect(extractYesNo('होय बरोबर')).toBe('yes'); expect(extractYesNo('yes')).toBe('yes')
    expect(extractYesNo('नाही')).toBe('no'); expect(extractYesNo('no')).toBe('no'); expect(extractYesNo('नहीं')).toBe('no')
    expect(extractYesNo('maybe')).toBeNull()
  })
  it('language', () => {
    expect(extractLanguage('मराठी')).toBe('mr-IN'); expect(extractLanguage('hindi')).toBe('hi-IN'); expect(extractLanguage('English please')).toBe('en-IN')
  })
  it('name', () => {
    expect(extractName('माझे नाव रमेश आहे')).toEqual({ status: 'ok', name: 'रमेश' })
    expect(extractName('my name is ramesh patil')).toEqual({ status: 'ok', name: 'Ramesh Patil' })
    expect(extractName('नको')).toEqual({ status: 'skip' })
    expect(extractName('skip')).toEqual({ status: 'skip' })
  })
})
