import { describe, it, expect } from 'vitest'
import { answer, answerChoice, createSession, currentTurn, editField, isComplete, noInput, start, toRequestInput, completionTurn, type Turn } from './ConversationEngine'
import { transition, canTransition, isCallActive } from './VoiceRequestMachine'

const NOW = new Date(2026, 11, 17, 10, 0, 0)

function run(answers: string[], lang: 'mr-IN' | 'hi-IN' | 'en-IN' = 'mr-IN'): Turn {
  let t = start(lang)
  for (const a of answers) t = answer(t.session, a, NOW)
  return t
}

describe('conversation flow (Marathi happy path)', () => {
  const happy = ['मराठी', 'जुन्नर', 'मला ट्रॅक्टर पाहिजे', 'नांगरणी', 'दीड एकर', 'उद्या', 'तातडीची', 'माहित नाही', 'नको']
  it('asks questions in the right order', () => {
    let t = start('mr-IN')
    expect(t.step).toBe('language')
    const steps: string[] = []
    for (const a of happy) { t = answer(t.session, a, NOW); steps.push(t.step) }
    expect(steps).toEqual(['village', 'machinery', 'operation', 'landArea', 'requiredDate', 'urgency', 'budget', 'farmerName', 'confirm'])
    expect(t.kind).toBe('confirm')
    expect(t.say).toContain('ही माहिती बरोबर आहे का')
  })
  it('collects the exact values for the scenario in the brief', () => {
    const t = run(happy)
    expect(t.session.data).toMatchObject({ village: 'Junnar', villageMatched: true, machineryType: 'tractor', operation: 'ploughing', landArea: 1.5, landUnit: 'acre', requiredDate: '2026-12-18', urgency: 'high', budgetAmount: null, farmerName: null })
    expect(isComplete(t.session)).toBe(true)
  })
  it('confirmation "yes" yields a ready turn and a voice-sourced request input', () => {
    const t = answer(run(happy).session, 'हो', NOW)
    expect(t.kind).toBe('ready')
    const input = toRequestInput(t.session)
    expect(input.source).toBe('browser_voice')
    expect(input.language).toBe('mr-IN')
    expect(input.machineryType).toBe('tractor')
    expect(input.consentGiven).toBe(true)
    expect(completionTurn(t.session).kind).toBe('complete')
  })
  it('refuses to build a request from incomplete data', () => {
    expect(() => toRequestInput(createSession())).toThrow()
  })
})

describe('clarification and retries', () => {
  it('asks for the unit instead of guessing', () => {
    let t = run(['english', 'junnar', 'tractor', 'ploughing'], 'en-IN')
    t = answer(t.session, '2', NOW)
    expect(t.step).toBe('landArea')
    expect(t.session.pendingArea).toBe(2)
    expect(t.say).toMatch(/acres or hectares/)
    expect(t.choices.map((c) => c.value)).toEqual(['acre', 'hectare'])
    t = answer(t.session, 'hectare', NOW)
    expect(t.session.data).toMatchObject({ landArea: 2, landUnit: 'hectare' })
    expect(t.step).toBe('requiredDate')
  })
  it('offers manual input after two failed attempts and never fabricates a value', () => {
    let t = run(['mr'.length ? 'मराठी' : '', 'जुन्नर'])
    expect(t.step).toBe('machinery')
    t = answer(t.session, 'अं अं काही नाही', NOW)
    expect(t.kind).toBe('retry'); expect(t.offerManual).toBe(false)
    t = answer(t.session, 'पुन्हा काहीतरी', NOW)
    expect(t.offerManual).toBe(true)
    expect(t.session.data.machineryType).toBeUndefined()
    expect(t.choices.length).toBeGreaterThan(5)
    t = answerChoice(t.session, 'harvester', NOW)
    expect(t.session.data.machineryType).toBe('harvester')
    expect(t.session.attempts).toBe(0)
  })
  it('unknown village is retained and confirmed, not replaced', () => {
    let t = run(['मराठी'])
    t = answer(t.session, 'शिवनेरीवाडी', NOW)
    expect(t.step).toBe('villageConfirm')
    expect(t.say).toContain('शिवनेरीवाडी')
    t = answer(t.session, 'हो', NOW)
    expect(t.session.data).toMatchObject({ village: 'शिवनेरीवाडी', villageMatched: false })
    expect(t.step).toBe('machinery')
  })
  it('saying no to an unknown village asks again', () => {
    let t = run(['मराठी', 'Kalamwadi'])
    t = answer(t.session, 'नाही', NOW)
    expect(t.step).toBe('village')
    expect(t.session.data.village).toBeUndefined()
  })
  it('silence counts as an attempt', () => {
    const t = noInput(start('mr-IN').session)
    expect(t.kind).toBe('retry'); expect(t.session.attempts).toBe(1)
  })
  it('past date is rejected', () => {
    let t = run(['english', 'junnar', 'tractor', 'sowing', '1 acre'], 'en-IN')
    t = answer(t.session, '10 december', NOW)
    expect(t.step).toBe('requiredDate'); expect(t.say).toMatch(/passed/)
  })
})

describe('review and edit', () => {
  const happy = ['english', 'Otur', 'sprayer', 'spraying', '3 acres', 'today', 'normal', '5000', 'Ramesh']
  it('"no" lets the farmer correct one field and returns to confirmation', () => {
    let t = run(happy, 'en-IN')
    expect(t.step).toBe('confirm')
    t = answer(t.session, 'no', NOW)
    expect(t.step).toBe('editSelect')
    t = answer(t.session, 'the date', NOW)
    expect(t.step).toBe('requiredDate')
    t = answer(t.session, 'tomorrow', NOW)
    expect(t.step).toBe('confirm')
    expect(t.session.data.requiredDate).toBe('2026-12-18')
    expect(t.session.data.village).toBe('Otur')
  })
  it('edit buttons use editField', () => {
    let t = run(happy, 'en-IN')
    t = editField(t.session, 'machineryType')
    expect(t.step).toBe('machinery')
    t = answer(t.session, 'harvester', NOW)
    expect(t.step).toBe('confirm')
    expect(t.session.data.machineryType).toBe('harvester')
  })
  it('keeps budget and name when provided', () => {
    const t = run(happy, 'en-IN')
    expect(t.session.data).toMatchObject({ budgetAmount: 5000, farmerName: 'Ramesh' })
  })
})

describe('languages', () => {
  it('supports Hindi and English prompts', () => {
    expect(start('hi-IN').say).toContain('नमस्ते')
    expect(start('en-IN').say).toContain('Hello')
    const t = run(['हिंदी'], 'mr-IN')
    expect(t.session.language).toBe('hi-IN')
    expect(t.say).toContain('गाँव')
  })
  it('currentTurn replays the same question', () => {
    const t = run(['मराठी'])
    expect(currentTurn(t.session).say).toContain('तुमचे गाव कोणते')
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
