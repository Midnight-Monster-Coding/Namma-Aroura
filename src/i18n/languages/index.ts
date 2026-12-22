import type { PartialDict } from './en'
import type { LanguageCode } from './registry'

/**
 * One lazily-loaded dictionary per language. A language whose registry `ui.status` is 'english-fallback'
 * has no loader on purpose: it is shown in English and labelled as such (never silently borrowed from Hindi).
 */
export const LOADERS: Partial<Record<LanguageCode, () => Promise<PartialDict>>> = {
  'mr-IN': () => import('./mr').then((m) => m.default),
  'hi-IN': () => import('./hi').then((m) => m.default),
  'kn-IN': () => import('./kn').then((m) => m.default),
  'bn-IN': () => import('./bn').then((m) => m.default),
  'gu-IN': () => import('./gu').then((m) => m.default),
  'ta-IN': () => import('./ta').then((m) => m.default),
  'te-IN': () => import('./te').then((m) => m.default),
  'ml-IN': () => import('./ml').then((m) => m.default),
}
