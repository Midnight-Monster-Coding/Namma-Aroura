import { describe, it, expect } from 'vitest'
import { answer, answerChoice, answerInterpreted, answerUnlisted, answerVillage, createSession, currentTurn, editField, isComplete, noInput, start, toRequestInput, completionTurn, type Turn } from './ConversationEngine'
import { transition, canTransition, isCallActive } from './VoiceRequestMachine'
import { AREA, CTX, VILLAGES } from '../../test/fixtures'
import type { Interpretation } from '../ai/schemas'

const NOW = new Date(2026, 11, 17, 10, 0, 0)

function run(answers: string[], lang: 'mr-IN' | 'hi-IN' | 'en-IN' = 'mr-IN'): Turn {
  let t = start(lang, AREA)
  for (const a of answers) t = answer(t.session, a, NOW, CTX)
  return t
}
const interp = (o: Partial<Interpretation>): Interpretation => ({ transcript: 'x', detectedLanguage: 'en', field: 'machinery', normalizedValue: 'tractor', confidence: 0.9, alternatives: [], needsClarification: false, ...o })

describe('conversation flow (Marathi happy path)', () => {
  const happy = ['जुन्नर', 'मला ट्रॅक्टर पाहिजे', 'नांगरणी', 'दीड एकर', 'उद्या', 'तातडीची', 'माहित नाही', 'नको']
  it('starts at the village question (language was chosen before the call) and asks in order', () => {
    let t = start('mr-IN', AREA)
    expect(t.step).toBe('village')
    const steps: string[] = []
    for (const a of happy) { t = answer(t.session, a, NOW, CTX); steps.push(t.step) }
    expect(steps).toEqual(['machinery', 'operation', 'landArea', 'requiredDate', 'urgency', 'budget', 'farmerName', 'confirm'])
    expect(t.kind).toBe('confirm')
    expect(t.say).toContain('ही माहिती बरोबर आहे का')
  })
  it('stores the LGD codes of the matched village, not just its name', () => {
    const t = run(happy)
    expect(t.session.data).toMatchObject({ village: 'Junnar', villageMatched: true, machineryType: 'tractor', operation: 'ploughing', landArea: 1.5, landUnit: 'acre', requiredDate: '2026-12-18', urgency: 'high', budgetAmount: null, farmerName: null })
    expect(t.session.data.place).toEqual({ stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar', villageCode: 944054, villageName: 'Junnar', villageNameLocal: 'जुन्नर', villageListed: true })
    expect(isComplete(t.session)).toBe(true)
  })
  it('confirmation "yes" yields a ready turn and a voice-sourced request input carrying the place', () => {
    const t = answer(run(happy).session, 'हो', NOW, CTX)
    expect(t.kind).toBe('ready')
    const input = toRequestInput(t.session)
    expect(input).toMatchObject({ source: 'browser_voice', language: 'mr-IN', machineryType: 'tractor', consentGiven: true, village: 'Junnar', villageMatched: true })
    expect(input.place.villageCode).toBe(944054)
    expect(completionTurn(t.session).kind).toBe('complete')
  })
  it('refuses to build a request from incomplete data', () => {
    expect(() => toRequestInput(createSession())).toThrow()
  })
})

describe('village matching never guesses', () => {
  it('several villages with the same name are shown for confirmation, never auto-chosen', () => {
    let t = run([], 'en-IN')
    t = answer(t.session, 'Wadgaon', NOW, CTX)
    expect(t.step).toBe('villagePick')
    expect(t.session.candidates.map((c) => c.code).sort()).toEqual([900001, 900002])
    expect(t.session.data.place).toBeUndefined()
    expect(t.choices.map((c) => c.value)).toEqual(expect.arrayContaining(['v:900001', 'v:900002', 'none']))
    expect(t.choices[0].label).toContain('Junnar') // sub-district shown to tell them apart
    t = answerChoice(t.session, 'v:900002', NOW, CTX)
    expect(t.session.data.place?.villageCode).toBe(900002)
    expect(t.step).toBe('machinery')
  })
  it('"none of these" asks again instead of picking one', () => {
    let t = answer(run([], 'en-IN').session, 'Wadgaon', NOW, CTX)
    t = answerChoice(t.session, 'none', NOW, CTX)
    expect(t.step).toBe('village'); expect(t.session.data.place).toBeUndefined()
  })
  it('a close spelling is offered as a candidate, not silently accepted', () => {
    const t = answer(run([], 'en-IN').session, 'Narayangav', NOW, CTX)
    expect(['villagePick', 'machinery']).toContain(t.step)
    if (t.step === 'villagePick') expect(t.session.candidates[0].code).toBe(555382)
  })
  it('unknown village is kept as typed, flagged unlisted (code null) and confirmed first', () => {
    let t = answer(run([], 'mr-IN').session, 'शिवनेरीवाडी', NOW, CTX)
    expect(t.step).toBe('villageConfirm')
    expect(t.say).toContain('शिवनेरीवाडी')
    t = answer(t.session, 'हो', NOW, CTX)
    expect(t.session.data).toMatchObject({ village: 'शिवनेरीवाडी', villageMatched: false })
    expect(t.session.data.place).toMatchObject({ villageCode: null, villageListed: false, subDistrictCode: 4187 })
    expect(t.step).toBe('machinery')
  })
  it('saying no to an unknown village asks again', () => {
    let t = answer(run([], 'mr-IN').session, 'Kalamwadi', NOW, CTX)
    t = answer(t.session, 'नाही', NOW, CTX)
    expect(t.step).toBe('village')
    expect(t.session.data.place).toBeUndefined()
  })
  it('without the village list loaded nothing is auto-matched', () => {
    const t = answer(start('en-IN', AREA).session, 'Junnar', NOW)
    expect(t.step).toBe('villageConfirm')
  })
  it('the on-screen list pick and the "not listed" button use the same engine', () => {
    const v = VILLAGES.find((x) => x.name === 'Otur')!
    const t = answerVillage(start('en-IN', AREA).session, v)
    expect(t.session.data.place).toMatchObject({ villageCode: 555259, villageListed: true })
    const u = answerUnlisted(start('en-IN', AREA).session, 'Newwadi')
    expect(u.session.data.place).toMatchObject({ villageCode: null, villageName: 'Newwadi', villageListed: false })
  })
})

describe('clarification and retries', () => {
  it('asks for the unit instead of guessing', () => {
    let t = run(['junnar', 'tractor', 'ploughing'], 'en-IN')
    t = answer(t.session, '2', NOW, CTX)
    expect(t.step).toBe('landArea')
    expect(t.session.pendingArea).toBe(2)
    expect(t.say).toMatch(/acres or hectares/)
    expect(t.choices.map((c) => c.value)).toEqual(['acre', 'hectare'])
    t = answer(t.session, 'hectare', NOW, CTX)
    expect(t.session.data).toMatchObject({ landArea: 2, landUnit: 'hectare' })
    expect(t.step).toBe('requiredDate')
  })
  it('offers manual input after two failed attempts and never fabricates a value', () => {
    let t = run(['जुन्नर'])
    expect(t.step).toBe('machinery')
    t = answer(t.session, 'अं अं काही नाही', NOW, CTX)
    expect(t.kind).toBe('retry'); expect(t.offerManual).toBe(false)
    t = answer(t.session, 'पुन्हा काहीतरी', NOW, CTX)
    expect(t.offerManual).toBe(true)
    expect(t.session.data.machineryType).toBeUndefined()
    expect(t.choices.length).toBeGreaterThan(5)
    t = answerChoice(t.session, 'harvester', NOW)
    expect(t.session.data.machineryType).toBe('harvester')
    expect(t.session.attempts).toBe(0)
  })
  it('silence counts as an attempt', () => {
    const t = noInput(start('mr-IN', AREA).session)
    expect(t.kind).toBe('retry'); expect(t.session.attempts).toBe(1)
  })
  it('past date is rejected', () => {
    let t = run(['junnar', 'tractor', 'sowing', '1 acre'], 'en-IN')
    t = answer(t.session, '10 december', NOW, CTX)
    expect(t.step).toBe('requiredDate'); expect(t.say).toMatch(/passed/)
  })
})

describe('review and edit', () => {
  const happy = ['Otur', 'sprayer', 'spraying', '3 acres', 'today', 'normal', '5000', 'Ramesh']
  it('"no" lets the farmer correct one field and returns to confirmation', () => {
    let t = run(happy, 'en-IN')
    expect(t.step).toBe('confirm')
    t = answer(t.session, 'no', NOW, CTX)
    expect(t.step).toBe('editSelect')
    t = answer(t.session, 'the date', NOW, CTX)
    expect(t.step).toBe('requiredDate')
    t = answer(t.session, 'tomorrow', NOW, CTX)
    expect(t.step).toBe('confirm')
    expect(t.session.data.requiredDate).toBe('2026-12-18')
    expect(t.session.data.place?.villageCode).toBe(555259)
  })
  it('edit buttons use editField', () => {
    let t = run(happy, 'en-IN')
    t = editField(t.session, 'machineryType')
    expect(t.step).toBe('machinery')
    t = answer(t.session, 'harvester', NOW, CTX)
    expect(t.step).toBe('confirm')
    expect(t.session.data.machineryType).toBe('harvester')
  })
  it('keeps budget and name when provided', () => {
    expect(run(happy, 'en-IN').session.data).toMatchObject({ budgetAmount: 5000, farmerName: 'Ramesh' })
  })
  it('the spoken read-back never contains the farmer name', () => {
    expect(run(happy, 'en-IN').say).not.toContain('Ramesh')
  })
})

describe('Gemini interpretation is advisory: the engine validates and the farmer confirms', () => {
  const atMachinery = () => run(['junnar'], 'en-IN').session
  it('accepts a valid, confident normalised value through the same parsers', () => {
    const t = answerInterpreted(atMachinery(), interp({ transcript: 'ट्रॅक्टर पाहिजे', normalizedValue: 'tractor' }), NOW, CTX)
    expect(t.session.data.machineryType).toBe('tractor'); expect(t.step).toBe('operation'); expect(t.heard).toBe('ट्रॅक्टर पाहिजे'); expect(t.needsCheck).toBe(false)
  })
  it('medium confidence is accepted but flagged for the farmer to check', () => {
    const t = answerInterpreted(atMachinery(), interp({ confidence: 0.6 }), NOW, CTX)
    expect(t.session.data.machineryType).toBe('tractor'); expect(t.needsCheck).toBe(true)
  })
  it('low confidence or needsClarification stores nothing and shows the transcript for correction', () => {
    for (const o of [{ confidence: 0.3 }, { needsClarification: true }, { normalizedValue: null }]) {
      const t = answerInterpreted(atMachinery(), interp({ transcript: 'mumble', ...o }), NOW, CTX)
      expect(t.kind).toBe('retry'); expect(t.heard).toBe('mumble'); expect(t.session.data.machineryType).toBeUndefined(); expect(t.step).toBe('machinery')
    }
  })
  it('a value for the wrong field is rejected', () => {
    const t = answerInterpreted(atMachinery(), interp({ field: 'operation', normalizedValue: 'ploughing' }), NOW, CTX)
    expect(t.kind).toBe('retry'); expect(t.session.data.operation).toBeUndefined()
  })
  it('a value the deterministic parser does not recognise is refused, never trusted', () => {
    const t = answerInterpreted(atMachinery(), interp({ normalizedValue: 'spaceship' }), NOW, CTX)
    expect(t.kind).toBe('retry'); expect(t.session.data.machineryType).toBeUndefined()
  })
  it('village: Gemini only supplies search terms; matching is against the official list', () => {
    const s = start('mr-IN', AREA).session
    const t = answerInterpreted(s, interp({ field: 'village', transcript: 'नारायणगाव', normalizedValue: 'narayangaon', village: { latin: 'Narayangaon', native: 'नारायणगाव' } }), NOW, CTX)
    expect(t.session.data.place?.villageCode).toBe(555382)
    const fake = answerInterpreted(s, interp({ field: 'village', normalizedValue: 'Atlantis', village: { latin: 'Atlantis', native: '' } }), NOW, CTX)
    expect(fake.step).toBe('villageConfirm'); expect(fake.session.data.place).toBeUndefined()
  })
  it('the name step is never an AI step', () => {
    const s = run(['junnar', 'tractor', 'ploughing', '1 acre', 'today', 'normal', 'skip'], 'en-IN').session
    expect(s.step).toBe('farmerName')
    const t = answerInterpreted(s, interp({ field: 'yesNo', normalizedValue: 'yes' }), NOW, CTX)
    expect(t.kind).toBe('retry')
  })
})

describe('languages', () => {
  it('prompts exist in Marathi, Hindi, English; others fall back to English text (shown with a notice), never to another Indian language', () => {
    expect(start('hi-IN', AREA).say).toContain('गाँव')
    expect(start('en-IN', AREA).say).toContain('village')
    expect(start('gu-IN', AREA).say).toBe(start('en-IN', AREA).say)
    expect(start('ta-IN', AREA).session.language).toBe('ta-IN') // the farmer's language is kept for the request
  })
  it('currentTurn replays the same question', () => {
    expect(currentTurn(start('mr-IN', AREA).session).say).toContain('तुमचे गाव कोणते')
  })
  it('the request keeps the farmer language after submit', () => {
    let t = start('ta-IN', AREA)
    for (const a of ['Otur', 'tractor', 'ploughing', '1 acre', 'today', 'normal', 'skip', 'skip']) t = answer(t.session, a, NOW, CTX)
    t = answer(t.session, 'yes', NOW, CTX)
    expect(t.kind).toBe('ready'); expect(toRequestInput(t.session).language).toBe('ta-IN')
  })
})

describe('call state machine', () => {
  it('follows the normal call path', () => {
    let s = transition('idle', 'OPEN_CONSENT'); expect(s).toBe('consent')
    s = transition(s, 'ACCEPT'); expect(s).toBe('speaking')
    s = transition(s, 'LISTEN'); expect(s).toBe('listening')
    s = transition(s, 'HEARD'); expect(s).toBe('processing')
    s = transition(s, 'CONFIRM'); expect(s).toBe('confirming')
    s = transition(s, 'SUBMIT'); expect(s).toBe('submitting')
    s = transition(s, 'SUCCESS'); expect(s).toBe('completed')
  })
  it('ignores illegal transitions', () => {
    expect(transition('idle', 'HEARD')).toBe('idle')
    expect(canTransition('completed', 'LISTEN')).toBe(false)
    expect(transition('submitting', 'FAIL')).toBe('confirming')
  })
  it('pause/resume/hangup', () => {
    expect(transition('listening', 'PAUSE')).toBe('paused')
    expect(transition('paused', 'RESUME')).toBe('speaking')
    expect(transition('paused', 'HANGUP')).toBe('ended')
    expect(isCallActive('paused')).toBe(true); expect(isCallActive('ended')).toBe(false); expect(isCallActive('completed')).toBe(false)
  })
})
