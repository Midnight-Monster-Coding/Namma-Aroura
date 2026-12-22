import { en, type Dict, type PartialDict, type TKey } from './languages/en'
import { getLanguage, isLanguageCode, DEFAULT_LANGUAGE, type LanguageCode } from './languages/registry'
import { LOADERS } from './languages'
import { CALL_STRINGS } from './languages/callStrings'

export type { TKey, Dict, PartialDict }

const cache = new Map<LanguageCode, PartialDict>([['en-IN', en as unknown as PartialDict]])

/** Load a language's dictionary once (code-split: each language is its own chunk). */
export async function loadDictionary(id: LanguageCode): Promise<PartialDict> {
  const hit = cache.get(id)
  if (hit) return hit
  const loader = LOADERS[id]
  const dict = { ...CALL_STRINGS[id], ...(loader ? await loader() : {}) }
  cache.set(id, dict)
  return dict
}
export const isDictionaryLoaded = (id: LanguageCode) => cache.has(id)

const interpolate = (s: string, params?: Record<string, string | number>) =>
  params ? s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m)) : s

/** Pure translate: selected language -> English fallback. Never throws, never returns an empty string. */
export function translate(id: LanguageCode, key: TKey, params?: Record<string, string | number>): string {
  const d = cache.get(id)
  const s = (d && d[key]) || en[key]
  return interpolate(s, params)
}
/** True when the string really exists in that language (not the English fallback). */
export const hasTranslation = (id: LanguageCode, key: TKey) => id === 'en-IN' || !!cache.get(id)?.[key]

export const sanitizeLanguage = (x: unknown): LanguageCode => (isLanguageCode(x) ? x : DEFAULT_LANGUAGE)
export const htmlLang = (id: LanguageCode) => getLanguage(id).htmlLang
export const dirOf = (id: LanguageCode) => (getLanguage(id).rtl ? 'rtl' : 'ltr')
export const ALL_KEYS = Object.keys(en) as TKey[]
