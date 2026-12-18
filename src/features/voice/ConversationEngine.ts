/**
 * Deterministic, UI-free and speech-API-free conversation engine.
 * It only maps (session, answer text) -> (new session, what to say next).
 * Speech I/O (browser today, telephony later) and persistence live elsewhere.
 */
import type { Language, LandUnit, MachineryType, NewRequestInput, Operation, Urgency } from '../../types/request'
import {
  extractBudget, extractFieldToEdit, extractLanguage, extractMachineryType, extractName,
  extractOperation, extractRequiredDate, extractUrgency, extractVillage, extractYesNo, parseLand, type FieldKey,
} from './SpeechParser'
import { PROMPTS, spokenSummary, summaryRows, type SummaryData } from './SpeechPrompts'
import { COLLECT_ORDER, choicesFor, type Choice, type StepId } from './ConversationFlow'

export interface Collected extends SummaryData {
  villageMatched?: boolean
}

export interface Session {
  language: Language
  step: StepId
  data: Collected
  completed: StepId[]
  attempts: number
  pendingVillage: string | null
  pendingArea: number | null
  pendingUnit: LandUnit | null
  returnToConfirm: boolean
  languageChosen: boolean
}

export type TurnKind = 'question' | 'retry' | 'confirm' | 'ready' | 'complete'
export interface Turn {
  session: Session
  /** full text to speak and display */
  say: string
  kind: TurnKind
  step: StepId
  choices: Choice[]
  /** true after two failed attempts: UI should surface typing / buttons prominently */
  offerManual: boolean
  /** fields updated by this answer (for UI highlight) */
  updated: string[]
}

export function createSession(language: Language = 'mr-IN'): Session {
  return { language, step: 'language', data: {}, completed: [], attempts: 0, pendingVillage: null, pendingArea: null, pendingUnit: null, returnToConfirm: false, languageChosen: false }
}

const clone = (s: Session): Session => ({ ...s, data: { ...s.data }, completed: [...s.completed] })

function questionFor(s: Session): string {
  const P = PROMPTS[s.language]
  switch (s.step) {
    case 'language': return P.language
    case 'village': return P.village
    case 'villageConfirm': return P.villageConfirm(s.pendingVillage ?? '')
    case 'machinery': return P.machinery
    case 'operation': return P.operation
    case 'landArea':
      if (s.pendingArea != null) return P.landUnit(s.pendingArea)
      if (s.pendingUnit) return P.landNeedsArea(s.pendingUnit)
      return P.land
    case 'requiredDate': return P.date
    case 'urgency': return P.urgency
    case 'budget': return P.budget
    case 'farmerName': return P.name
    case 'confirm': return `${spokenSummary(s.language, s.data)} ${P.confirmQ}`
    case 'editSelect': return P.editSelect
    case 'done': return P.completed
  }
}

function exampleFor(s: Session): string {
  const P = PROMPTS[s.language]
  switch (s.step) {
    case 'village': return P.villageEx
    case 'machinery': return P.machineryEx
    case 'operation': return P.operationEx
    case 'landArea': return s.pendingArea != null || s.pendingUnit ? '' : P.landEx
    case 'requiredDate': return P.dateEx
    case 'urgency': return P.urgencyEx
    case 'budget': return P.budgetEx
    case 'farmerName': return P.nameEx
    default: return ''
  }
}

function makeTurn(s: Session, say: string, kind: TurnKind, updated: string[] = []): Turn {
  return {
    session: s, say, kind, step: s.step, updated,
    choices: choicesFor(s.step, s.language, { pendingArea: s.pendingArea, needsUnitOnly: !!s.pendingUnit && s.pendingArea == null }),
    offerManual: s.attempts >= 2,
  }
}

/** Ask the current question again from the top (used on start, replay, resume). */
export function currentTurn(s: Session): Turn {
  const kind: TurnKind = s.step === 'confirm' ? 'confirm' : s.step === 'done' ? 'complete' : 'question'
  return makeTurn(s, questionFor(s), kind)
}

export function start(language: Language = 'mr-IN'): Turn {
  return currentTurn(createSession(language))
}

function nextStep(s: Session): StepId {
  if (s.returnToConfirm) return 'confirm'
  const n = COLLECT_ORDER.find((st) => !s.completed.includes(st))
  return n ?? 'confirm'
}

function advance(s: Session, updated: string[], ack = true): Turn {
  s.attempts = 0
  s.pendingVillage = null; s.pendingArea = null; s.pendingUnit = null
  if (!s.completed.includes(s.step) && COLLECT_ORDER.includes(s.step)) s.completed.push(s.step)
  s.step = nextStep(s)
  s.returnToConfirm = false
  const P = PROMPTS[s.language]
  const q = questionFor(s)
  return makeTurn(s, ack && s.step !== 'confirm' ? `${P.ack} ${q}` : q, s.step === 'confirm' ? 'confirm' : 'question', updated)
}

function retry(s: Session, reasonText?: string): Turn {
  s.attempts += 1
  const P = PROMPTS[s.language]
  const parts = [reasonText ?? P.retryIntro]
  parts.push(questionFor(s))
  const ex = exampleFor(s)
  if (ex) parts.push(ex)
  if (s.attempts >= 2) parts.push(P.useButtons)
  return makeTurn(s, parts.join(' '), 'retry')
}

/** Speech adapter heard nothing (silence / too quiet). */
export function noInput(session: Session): Turn {
  const s = clone(session)
  s.attempts += 1
  const P = PROMPTS[s.language]
  const say = [P.noInput, s.attempts >= 2 ? P.useButtons : ''].filter(Boolean).join(' ')
  return makeTurn(s, say, 'retry')
}

export function setLanguage(session: Session, language: Language): Turn {
  const s = clone(session)
  s.language = language
  s.languageChosen = true
  return currentTurn(s)
}

/** Jump back to one field (used by "edit" buttons and by the "no" answer on confirmation). */
export function editField(session: Session, field: FieldKey): Turn {
  const s = clone(session)
  const map: Record<FieldKey, StepId> = { village: 'village', machineryType: 'machinery', operation: 'operation', land: 'landArea', requiredDate: 'requiredDate', urgency: 'urgency', budgetAmount: 'budget', farmerName: 'farmerName' }
  s.step = map[field]
  s.completed = s.completed.filter((x) => x !== s.step)
  s.attempts = 0; s.pendingVillage = null; s.pendingArea = null; s.pendingUnit = null
  s.returnToConfirm = true
  return currentTurn(s)
}

export function answer(session: Session, text: string, now: Date = new Date()): Turn {
  const s = clone(session)
  const P = PROMPTS[s.language]
  const raw = (text ?? '').trim()
  if (!raw) return noInput(session)

  switch (s.step) {
    case 'language': {
      const lang = extractLanguage(raw)
      if (!lang) return retry(s)
      s.language = lang; s.languageChosen = true
      return advance(s, ['language'], false)
    }
    case 'village': {
      const r = extractVillage(raw)
      if (r.status === 'matched') { s.data.village = r.village.name; s.data.villageMatched = true; return advance(s, ['village']) }
      if (r.status === 'unmatched') { s.pendingVillage = r.raw; s.step = 'villageConfirm'; s.attempts = 0; return makeTurn(s, questionFor(s), 'question') }
      return retry(s)
    }
    case 'villageConfirm': {
      const yn = extractYesNo(raw)
      if (yn === 'yes') { s.data.village = s.pendingVillage ?? undefined; s.data.villageMatched = false; s.step = 'village'; return advance(s, ['village']) }
      if (yn === 'no') { s.step = 'village'; s.pendingVillage = null; s.attempts = 0; return makeTurn(s, `${P.ack} ${P.village}`, 'question') }
      return retry(s)
    }
    case 'machinery': {
      const m = extractMachineryType(raw)
      if (!m) return retry(s)
      s.data.machineryType = m as MachineryType
      return advance(s, ['machineryType'])
    }
    case 'operation': {
      const o = extractOperation(raw)
      if (!o) return retry(s)
      s.data.operation = o as Operation
      return advance(s, ['operation'])
    }
    case 'landArea': {
      const r = parseLand(raw, s.pendingArea, s.pendingUnit)
      if (r.status === 'ok') { s.data.landArea = r.area; s.data.landUnit = r.unit; return advance(s, ['land']) }
      if (r.status === 'needs_unit') { s.pendingArea = r.area; s.pendingUnit = null; s.attempts = 0; return makeTurn(s, questionFor(s), 'question') }
      if (r.status === 'needs_area') { s.pendingUnit = r.unit; s.pendingArea = null; s.attempts = 0; return makeTurn(s, questionFor(s), 'question') }
      if (r.reason === 'not_understood') return retry(s)
      s.pendingArea = null; s.pendingUnit = null
      return retry(s, P.landInvalid)
    }
    case 'requiredDate': {
      const r = extractRequiredDate(raw, now)
      if (r.status === 'ok') { s.data.requiredDate = r.iso; s.data.dateNote = r.note; return advance(s, ['requiredDate']) }
      if (r.status === 'ambiguous') return retry(s, r.reason === 'no_month' ? P.dateNoMonth : P.retryIntro)
      if (r.reason === 'past') return retry(s, P.pastDate)
      if (r.reason === 'too_far') return retry(s, P.tooFar)
      return retry(s)
    }
    case 'urgency': {
      const u = extractUrgency(raw)
      if (!u) return retry(s)
      s.data.urgency = u as Urgency
      return advance(s, ['urgency'])
    }
    case 'budget': {
      const b = extractBudget(raw)
      if (b.status === 'ok') { s.data.budgetAmount = b.amount; return advance(s, ['budgetAmount']) }
      if (b.status === 'skip') { s.data.budgetAmount = null; return advance(s, ['budgetAmount']) }
      return retry(s, P.budgetInvalid)
    }
    case 'farmerName': {
      const n = extractName(raw)
      if (n.status === 'ok') { s.data.farmerName = n.name; return advance(s, ['farmerName']) }
      if (n.status === 'skip') { s.data.farmerName = null; return advance(s, ['farmerName']) }
      return retry(s)
    }
    case 'confirm': {
      const yn = extractYesNo(raw)
      if (yn === 'yes') { s.attempts = 0; return makeTurn(s, '', 'ready') }
      if (yn === 'no') { s.step = 'editSelect'; s.attempts = 0; return makeTurn(s, questionFor(s), 'question') }
      return retry(s)
    }
    case 'editSelect': {
      const f = extractFieldToEdit(raw)
      if (!f) return retry(s)
      return editField(s, f)
    }
    default:
      return currentTurn(s)
  }
}

/** Button press – same code path as speech via canonical English phrases. */
export function answerChoice(session: Session, value: string, now: Date = new Date()): Turn {
  if (session.step === 'confirm' && value === 'no') return answer(session, 'no', now)
  return answer(session, value, now)
}

export function isComplete(s: Session): boolean {
  const d = s.data
  return !!(d.village && d.machineryType && d.operation && d.landArea && d.landUnit && d.requiredDate && d.urgency)
}

/** Convert confirmed session data into the shared request shape (never invents missing fields). */
export function toRequestInput(s: Session, source: 'browser_voice' | 'manual_web' = 'browser_voice'): NewRequestInput {
  const d = s.data
  if (!isComplete(s)) throw new Error('Request is incomplete')
  return {
    source, language: s.language,
    farmerName: d.farmerName ?? null,
    village: d.village!, villageMatched: d.villageMatched ?? false,
    landmark: null,
    machineryType: d.machineryType!, operation: d.operation!,
    landArea: d.landArea!, landUnit: d.landUnit!,
    requiredDate: d.requiredDate!, dateNote: d.dateNote ?? null,
    urgency: d.urgency!, budgetAmount: d.budgetAmount ?? null,
    notes: null, consentGiven: true,
  }
}

export function completionTurn(session: Session): Turn {
  const s = clone(session); s.step = 'done'
  return makeTurn(s, PROMPTS[s.language].completed, 'complete')
}

export { summaryRows }
