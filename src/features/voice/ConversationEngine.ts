/**
 * Deterministic, UI-free and speech-API-free conversation engine.
 * It only maps (session, answer text) -> (new session, what to say next).
 * Speech I/O (browser today, telephony later) and persistence live elsewhere.
 */
import type { Language, LandUnit, MachineryType, NewRequestInput, Operation, Urgency } from '../../types/request'
import {
  extractBudget, extractFieldToEdit, extractLanguage, extractMachineryType, extractName,
  extractOperation, extractRequiredDate, extractUrgency, extractYesNo, cleanVillageText, parseLand, type FieldKey,
} from './SpeechParser'
import { getPrompts, spokenSummary, summaryRows, type SummaryData } from './SpeechPrompts'
import { COLLECT_ORDER, choicesFor, type Choice, type StepId, type VillageChoiceInput } from './ConversationFlow'
import type { Place, Village } from '../location/types'
import { matchVillage } from '../location/search'
import type { Interpretation, AiField } from '../ai/schemas'

/** The administrative context chosen BEFORE the call (state -> district -> sub-district). It disambiguates village names. */
export interface AreaCtx { stateCode: number; stateName: string; districtCode: number; districtName: string; subDistrictCode: number; subDistrictName: string }
/** Villages of the selected sub-district, loaded by the caller (the engine itself does no I/O). */
export interface VillageContext { villages: Village[] }
export const MIN_CONFIDENCE = 0.5
export const CHECK_CONFIDENCE = 0.75

export interface Collected extends SummaryData {
  villageMatched?: boolean
  /** LGD place incl. codes; set only after the farmer picked/confirmed a village */
  place?: Place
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
  area: AreaCtx | null
  /** villages offered for confirmation (never auto-chosen when several match) */
  candidates: VillageChoiceInput[]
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
  /** what the AI/browser heard, shown for correction */
  heard?: string
  /** accepted but with medium confidence: UI asks the farmer to check it */
  needsCheck?: boolean
}

/** The language is chosen on the consent screen before the call, so the conversation starts at the village question. */
export function createSession(language: Language = 'en-IN', area: AreaCtx | null = null): Session {
  return { language, step: 'village', data: {}, completed: [], attempts: 0, pendingVillage: null, pendingArea: null, pendingUnit: null, returnToConfirm: false, languageChosen: true, area, candidates: [] }
}

const clone = (s: Session): Session => ({ ...s, data: { ...s.data }, completed: [...s.completed], candidates: [...(s.candidates ?? [])] })

function questionFor(s: Session): string {
  const P = getPrompts(s.language)
  switch (s.step) {
    case 'language': return P.language
    case 'village': return P.village
    case 'villagePick': return P.villagePick(s.candidates.map((c) => c.name).join('; '))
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
  const P = getPrompts(s.language)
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
    choices: choicesFor(s.step, s.language, { pendingArea: s.pendingArea, needsUnitOnly: !!s.pendingUnit && s.pendingArea == null, candidates: s.candidates }),
    offerManual: s.attempts >= 2,
  }
}

/** Ask the current question again from the top (used on start, replay, resume). */
export function currentTurn(s: Session): Turn {
  const kind: TurnKind = s.step === 'confirm' ? 'confirm' : s.step === 'done' ? 'complete' : 'question'
  return makeTurn(s, questionFor(s), kind)
}

export function start(language: Language = 'en-IN', area: AreaCtx | null = null): Turn {
  return currentTurn(createSession(language, area))
}

function nextStep(s: Session): StepId {
  if (s.returnToConfirm) return 'confirm'
  const n = COLLECT_ORDER.find((st) => !s.completed.includes(st))
  return n ?? 'confirm'
}

function advance(s: Session, updated: string[], ack = true): Turn {
  s.attempts = 0
  s.pendingVillage = null; s.pendingArea = null; s.pendingUnit = null; s.candidates = []
  if (!s.completed.includes(s.step) && COLLECT_ORDER.includes(s.step)) s.completed.push(s.step)
  s.step = nextStep(s)
  s.returnToConfirm = false
  const P = getPrompts(s.language)
  const q = questionFor(s)
  return makeTurn(s, ack && s.step !== 'confirm' ? `${P.ack} ${q}` : q, s.step === 'confirm' ? 'confirm' : 'question', updated)
}

function retry(s: Session, reasonText?: string): Turn {
  s.attempts += 1
  const P = getPrompts(s.language)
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
  const P = getPrompts(s.language)
  // keep the question on screen: the farmer has to know what is still being asked
  const say = [P.noInput, s.attempts >= 2 ? P.useButtons : '', currentTurn(s).say].filter(Boolean).join(' ')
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
  s.attempts = 0; s.pendingVillage = null; s.pendingArea = null; s.pendingUnit = null; s.candidates = []
  s.returnToConfirm = true
  return currentTurn(s)
}

export function answer(session: Session, text: string, now: Date = new Date(), ctx?: VillageContext, hints?: { villageNames?: string[] }): Turn {
  const s = clone(session)
  const P = getPrompts(s.language)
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
      // Final matching is ALWAYS against the official sub-district list; the spoken/typed text (or Gemini's
      // normalisation of it) only provides search terms. Several matches => the farmer chooses.
      const cleaned = cleanVillageText(raw)
      if (!cleaned) return retry(s)
      const cands = ctx && s.area ? matchVillage(ctx.villages, [cleaned, ...(hints?.villageNames ?? [])]) : []
      const top = cands[0]
      if (top && top.how === 'exact' && (cands.length === 1 || cands[1].score < 100)) return chooseVillage(s, top.village)
      if (cands.length) {
        s.candidates = cands.slice(0, 5).map((c) => ({ code: c.village.code, name: c.village.name, local: c.village.local, sub: s.area?.subDistrictName }))
        s.step = 'villagePick'; s.attempts = 0
        return makeTurn(s, questionFor(s), 'question')
      }
      s.pendingVillage = cleaned; s.step = 'villageConfirm'; s.attempts = 0
      return makeTurn(s, questionFor(s), 'question')
    }
    case 'villagePick': {
      const m = /^v:(\d+)$/.exec(raw)
      const byCode = m ? s.candidates.find((c) => c.code === Number(m[1])) : undefined
      if (byCode && ctx) { const v = ctx.villages.find((x) => x.code === byCode.code); if (v) return chooseVillage(s, v) }
      if (extractYesNo(raw) === 'no' || /^(none|none of these)$/i.test(raw)) { s.step = 'village'; s.candidates = []; s.attempts = 0; return makeTurn(s, `${P.ack} ${P.village}`, 'question') }
      // maybe the farmer repeated one of the names: narrow within the offered candidates only
      if (ctx) {
        const offered = ctx.villages.filter((v) => s.candidates.some((c) => c.code === v.code))
        const again = matchVillage(offered, [raw, ...(hints?.villageNames ?? [])])
        if (again.length === 1 || (again[0] && again[0].how === 'exact' && again[1]?.score !== again[0].score)) return chooseVillage(s, again[0].village)
      }
      return retry(s)
    }
    case 'villageConfirm': {
      const yn = extractYesNo(raw)
      if (yn === 'yes') {
        if (!s.area) return retry(s)
        const name = (s.pendingVillage ?? '').trim()
        if (name.length < 2) return retry(s)
        s.data.village = name; s.data.villageLabel = `${name} (${s.area.subDistrictName}, ${s.area.districtName}) – to be checked`; s.data.villageMatched = false
        s.data.place = { ...s.area, villageCode: null, villageName: name, villageNameLocal: null, villageListed: false }
        s.step = 'village'; return advance(s, ['village'])
      }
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


function chooseVillage(s: Session, v: Village): Turn {
  if (!s.area) return retry(s)
  s.data.village = v.name
  s.data.villageLabel = `${v.name} (${s.area.subDistrictName}, ${s.area.districtName})`
  s.data.villageMatched = true
  s.data.place = { ...s.area, villageCode: v.code, villageName: v.name, villageNameLocal: v.local || null, villageListed: true }
  s.step = 'village'
  return advance(s, ['village'])
}

/** Direct pick from the on-screen official list. Same result as the spoken path. */
export function answerVillage(session: Session, v: Village): Turn {
  const s = clone(session)
  s.step = 'village'
  return chooseVillage(s, v)
}
/** "My village is not listed": keeps the typed name and flags the request for administrator review. */
export function answerUnlisted(session: Session, name: string): Turn {
  const s = clone(session)
  s.step = 'villageConfirm'; s.pendingVillage = name.trim()
  return answer(s, 'yes')
}

/** Which AI field (if any) corresponds to the current step. farmerName is deliberately absent: names are never sent to Gemini. */
export function aiFieldFor(step: StepId): AiField | null {
  switch (step) {
    case 'village': case 'villagePick': return 'village'
    case 'machinery': return 'machinery'
    case 'operation': return 'operation'
    case 'landArea': return 'land'
    case 'requiredDate': return 'date'
    case 'urgency': return 'urgency'
    case 'budget': return 'budget'
    case 'villageConfirm': case 'confirm': return 'yesNo'
    default: return null
  }
}

/**
 * Apply a Gemini interpretation. The model only SUGGESTS a normalised value; the same deterministic parsers/validators
 * as for typed text decide whether it is acceptable, and anything doubtful goes back to the farmer for correction.
 */
export function answerInterpreted(session: Session, i: Interpretation, now: Date = new Date(), ctx?: VillageContext): Turn {
  const field = aiFieldFor(session.step)
  const P = getPrompts(session.language)
  const asRetry = (reason?: string): Turn => { const t = retry(clone(session), reason); return { ...t, heard: i.transcript } }
  if (!field || i.field !== field) return asRetry()
  if (i.needsClarification || i.confidence < MIN_CONFIDENCE || !i.normalizedValue) {
    // alternatives become buttons for closed-choice fields; otherwise the transcript is shown for correction
    return asRetry(P.retryIntro)
  }
  const t = answer(session, i.normalizedValue, now, ctx, { villageNames: [i.village?.latin ?? '', i.village?.native ?? '', i.transcript].filter(Boolean) })
  const accepted = t.session !== undefined && (t.kind !== 'retry')
  return { ...t, heard: i.transcript, needsCheck: accepted && i.confidence < CHECK_CONFIDENCE }
}

/** Button press – same code path as speech via canonical English phrases. */
export function answerChoice(session: Session, value: string, now: Date = new Date(), ctx?: VillageContext): Turn {
  if (session.step === 'confirm' && value === 'no') return answer(session, 'no', now)
  return answer(session, value, now, ctx)
}

export function isComplete(s: Session): boolean {
  const d = s.data
  return !!(d.place && d.village && d.machineryType && d.operation && d.landArea && d.landUnit && d.requiredDate && d.urgency)
}

/** Convert confirmed session data into the shared request shape (never invents missing fields). */
export function toRequestInput(s: Session, source: 'browser_voice' | 'manual_web' = 'browser_voice'): NewRequestInput {
  const d = s.data
  if (!isComplete(s)) throw new Error('Request is incomplete')
  return {
    source, language: s.language,
    farmerName: d.farmerName ?? null,
    place: d.place!, village: d.place!.villageName, villageMatched: d.place!.villageListed,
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
  return makeTurn(s, getPrompts(s.language).completed, 'complete')
}

export { summaryRows }
