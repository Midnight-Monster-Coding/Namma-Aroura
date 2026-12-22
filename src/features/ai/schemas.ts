/**
 * Strict contract for what Gemini may return. Model output is NEVER trusted: it is parsed as JSON, validated with Zod,
 * checked against the field that was asked about, and its value must belong to the canonical vocabulary of that field.
 * Anything else becomes "needs clarification" – a value is never invented.
 */
import { z } from 'zod'

export const AI_FIELDS = ['village', 'machinery', 'operation', 'land', 'date', 'urgency', 'budget', 'yesNo'] as const
export type AiField = (typeof AI_FIELDS)[number]

export const MACHINERY_VALUES = ['tractor', 'rotavator', 'harvester', 'sprayer', 'seed drill', 'thresher', 'cultivator', 'plough', 'water tanker', 'other'] as const
export const OPERATION_VALUES = ['ploughing', 'sowing', 'harvesting', 'spraying', 'land preparation', 'transport', 'irrigation', 'other'] as const
export const URGENCY_VALUES = ['normal', 'high', 'emergency'] as const

export const InterpretationSchema = z.object({
  transcript: z.string().trim().max(400),
  detectedLanguage: z.string().trim().max(40),
  field: z.enum(AI_FIELDS),
  normalizedValue: z.string().trim().max(120).nullable(),
  village: z.object({ latin: z.string().trim().max(80), native: z.string().trim().max(80) }).nullable().optional(),
  confidence: z.number().min(0).max(1),
  alternatives: z.array(z.object({ value: z.string().trim().max(120), label: z.string().trim().max(120).optional() })).max(4).default([]),
  needsClarification: z.boolean(),
  clarificationReason: z.string().trim().max(200).nullable().optional(),
})
export type Interpretation = z.infer<typeof InterpretationSchema>

/** JSON Schema sent to Gemini (hand-written: only keywords the API is known to accept). */
export const RESPONSE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    transcript: { type: 'string' },
    detectedLanguage: { type: 'string' },
    field: { type: 'string', enum: [...AI_FIELDS] },
    normalizedValue: { type: 'string', nullable: true },
    village: { type: 'object', nullable: true, properties: { latin: { type: 'string' }, native: { type: 'string' } }, required: ['latin', 'native'] },
    confidence: { type: 'number' },
    alternatives: { type: 'array', items: { type: 'object', properties: { value: { type: 'string' }, label: { type: 'string' } }, required: ['value'] } },
    needsClarification: { type: 'boolean' },
    clarificationReason: { type: 'string', nullable: true },
  },
  required: ['transcript', 'detectedLanguage', 'field', 'normalizedValue', 'confidence', 'alternatives', 'needsClarification'],
} as const

const DATE_TOKENS = ['today', 'tomorrow', 'few days']

/** Is `value` a legal canonical value for `field`? Pure; used to reject model output that is "valid JSON, wrong content". */
export function isCanonical(field: AiField, value: string): boolean {
  const v = value.trim().toLowerCase()
  switch (field) {
    case 'machinery': return (MACHINERY_VALUES as readonly string[]).includes(v)
    case 'operation': return (OPERATION_VALUES as readonly string[]).includes(v)
    case 'urgency': return (URGENCY_VALUES as readonly string[]).includes(v)
    case 'yesNo': return v === 'yes' || v === 'no'
    case 'budget': return v === 'skip' || /^\d{1,8}$/.test(v)
    case 'land': return /^\d{1,4}(\.\d{1,2})?( (acre|hectare))?$/.test(v)
    case 'date': return DATE_TOKENS.includes(v) || /^\d{4}-\d{2}-\d{2}$/.test(v)
    case 'village': return v.length >= 2 && v.length <= 80
  }
}

export class InterpretationError extends Error { constructor(public reason: 'not_json' | 'schema' | 'wrong_field') { super(reason) } }

/**
 * Parse + validate raw model text. Throws InterpretationError for unusable output.
 * A well-formed answer with a non-canonical value is downgraded to "needs clarification" (value dropped), never accepted.
 */
export function parseInterpretation(raw: string, expectedField: AiField): Interpretation {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  let json: unknown
  try { json = JSON.parse(text) } catch { throw new InterpretationError('not_json') }
  const r = InterpretationSchema.safeParse(json)
  if (!r.success) throw new InterpretationError('schema')
  const i = r.data
  if (i.field !== expectedField) throw new InterpretationError('wrong_field')
  if (i.normalizedValue !== null && !isCanonical(expectedField, i.normalizedValue)) {
    return { ...i, normalizedValue: null, needsClarification: true, confidence: Math.min(i.confidence, 0.2), clarificationReason: 'value_not_canonical' }
  }
  if (i.normalizedValue === null && !i.needsClarification) return { ...i, needsClarification: true }
  return { ...i, normalizedValue: i.normalizedValue?.toLowerCase() ?? null }
}
