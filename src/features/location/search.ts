/** Name search/matching over official LGD names. Pure functions, no I/O. */
import type { Village } from './types'

/** lower-case, strip Latin diacritics, unify punctuation/spacing; Indic scripts are kept as they are. */
export function normName(s: string): string {
  return (s ?? '').normalize('NFC').toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').normalize('NFC')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/[().,/\\\-_'’"`]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Collapses common spelling variants of Latin-script place names so "Narayangaon" ~ "Narayangav" ~ "Narayan Gaon". */
export function phoneticKey(s: string): string {
  let t = normName(s).replace(/ /g, '')
  if (/[^\x00-\x7f]/.test(t)) return t
  return t.replace(/ph/g, 'f').replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/w/g, 'v').replace(/gaon|gav|gaan|gam|gram/g, 'g').replace(/pur$|poor$|pura$/g, 'pur').replace(/(.)\1+/g, '$1').replace(/[aeiouh]/g, (c, i) => (i === 0 ? c : ''))
}

export interface Ranked<T> { item: T; score: number }

/** Substring/prefix search. score: 3 exact, 2 starts-with, 1.5 word-start, 1 contains. Stable, capped by `limit`. */
export function rankSearch<T>(items: T[], query: string, keys: (x: T) => string[], limit = 200): T[] {
  const q = normName(query)
  if (!q) return items.slice(0, limit)
  const out: Ranked<T>[] = []
  for (const item of items) {
    let best = 0
    for (const k of keys(item)) {
      const n = normName(k)
      if (!n) continue
      const sc = n === q ? 3 : n.startsWith(q) ? 2 : n.includes(` ${q}`) ? 1.5 : n.includes(q) ? 1 : 0
      if (sc > best) best = sc
    }
    if (best) out.push({ item, score: best })
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit).map((r) => r.item)
}

export const villageKeys = (v: Village) => [v.name, v.local, String(v.code)]

/** Levenshtein distance with an early cut-off (cheap for short place names). */
export function editDistance(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let cur = [i]; let rowMin = i
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      cur.push(v); if (v < rowMin) rowMin = v
    }
    if (rowMin > max) return max + 1
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j]
  }
  return prev[b.length]
}

export interface VillageCandidate { village: Village; score: number; how: 'exact' | 'phonetic' | 'prefix' | 'close' }

/**
 * Match a spoken/typed village name against villages of ONE sub-district (or district) from the official directory.
 * Returns candidates best-first. It never "picks" for the caller: the UI must show candidates (with sub-district)
 * and ask the farmer to confirm – even for a single candidate.
 */
export function matchVillage(villages: Village[], spoken: string[], max = 6): VillageCandidate[] {
  const queries = spoken.map(normName).filter(Boolean)
  const pq = spoken.map(phoneticKey).filter(Boolean)
  if (!queries.length) return []
  const out: VillageCandidate[] = []
  for (const v of villages) {
    const names = [v.name, v.local].filter(Boolean)
    const norm = names.map(normName); const ph = names.map(phoneticKey)
    let score = 0; let how: VillageCandidate['how'] = 'close'
    if (queries.some((q) => norm.includes(q))) { score = 100; how = 'exact' }
    else if (pq.some((q) => q && ph.includes(q))) { score = 80; how = 'phonetic' }
    else if (queries.some((q) => q.length >= 4 && norm.some((n) => n.startsWith(q) || q.startsWith(n)))) { score = 55; how = 'prefix' }
    else {
      const d = Math.min(...queries.flatMap((q) => norm.map((n) => (q.length < 5 || n.length < 5 ? 99 : editDistance(q, n, 2)))))
      if (d <= 2) { score = 40 - d * 8; how = 'close' }
    }
    if (score) out.push({ village: v, score: score + (v.status === 0 ? 1 : 0), how })
  }
  return out.sort((a, b) => b.score - a.score || a.village.name.localeCompare(b.village.name)).slice(0, max)
}
