/**
 * LEGACY demo data from the original Junnar-only prototype – NOT a village directory any more.
 * The master directory is the LGD dataset (public/data/locations). This file only exists so that
 *   1. old Firestore/demo documents that stored just a village NAME can be migrated to LGD codes, and
 *   2. the demo map has the few hand-entered (approximate, unverified) village-centre points it always had.
 *
 * Every `lgd` code below was checked against the imported LGD export (see src/features/location/location.test.ts,
 * which re-verifies them against public/data/locations). Names that could NOT be matched are listed in
 * `UNMATCHED_LEGACY` and are migrated as "village not listed – needs review" instead of being guessed.
 */
import type { Place } from '../features/location/types'

export const JUNNAR_BASE = {
  stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar',
} as const

export interface LegacyVillage {
  id: string
  lgdCode: number
  lgdName: string
  lgdLocal: string
  /** 'exact' = same name in LGD; 'spelling-variant' = LGD spells it differently */
  match: 'exact' | 'spelling-variant'
  aliases: string[]
}

export const LEGACY_VILLAGES: LegacyVillage[] = [
  { id: 'junnar', lgdCode: 944054, lgdName: 'Junnar', lgdLocal: 'जुन्नर', match: 'exact', aliases: ['junnar', 'junner', 'junar', 'जुन्नर', 'जुन्नेर', 'ಜುನ್ನರ್', 'জুন্নার'] },
  { id: 'narayangaon', lgdCode: 555382, lgdName: 'Narayangaon', lgdLocal: 'नारायणगांव', match: 'exact', aliases: ['narayangaon', 'narayangav', 'narayan gaon', 'नारायणगाव', 'नारायणगांव', 'नारायण गाव', 'ನಾರಾಯಣಗಾಂವ್', 'নারায়ণগাঁও'] },
  { id: 'otur', lgdCode: 555259, lgdName: 'Otur', lgdLocal: 'ओतूर', match: 'exact', aliases: ['otur', 'ootur', 'ओतूर', 'ओतुर', 'ಓತೂರ್', 'ওতুর'] },
  { id: 'alephata', lgdCode: 555272, lgdName: 'Alefata', lgdLocal: 'आळेफाटा', match: 'spelling-variant', aliases: ['alephata', 'alefata', 'aale phata', 'ale phata', 'आळेफाटा', 'आळे फाटा', 'आलेफाटा', 'ಆಳೆಫಾಟಾ', 'আলেফাটা'] },
  { id: 'ale', lgdCode: 555275, lgdName: 'Ale', lgdLocal: 'आळे', match: 'exact', aliases: ['ale', 'aale', 'आळे', 'आले', 'ಆಳೆ', 'আলে'] },
  { id: 'belhe', lgdCode: 555402, lgdName: 'Belhe', lgdLocal: 'बेल्हे', match: 'exact', aliases: ['belhe', 'belhey', 'bela', 'बेल्हे', 'बेल्हा', 'ಬೆಲ್ಹೆ', 'বেল্হে'] },
  { id: 'ozar', lgdCode: 555372, lgdName: 'Ozar', lgdLocal: 'ओझर', match: 'exact', aliases: ['ozar', 'ojhar', 'ozhar', 'ओझर', 'ಓಝರ್', 'ওজার'] },
  { id: 'rajuri', lgdCode: 555395, lgdName: 'Rajuri', lgdLocal: 'राजूरी', match: 'exact', aliases: ['rajuri', 'rajoori', 'राजुरी', 'राजूरी', 'ರಾಜುರಿ', 'রাজুরি'] },
  { id: 'pimpalgaon-joga', lgdCode: 555239, lgdName: 'Pimpalgaon Joga', lgdLocal: 'पिंपळगाव जोगा', match: 'exact', aliases: ['pimpalgaon joga', 'pimpalgav joga', 'पिंपळगाव जोगा', 'पिंपलगांव जोगा', 'ಪಿಂಪಳಗಾಂವ್ ಜೋಗಾ', 'পিম্পলগাঁও জোগা'] },
  { id: 'khodad', lgdCode: 555388, lgdName: 'Khodad', lgdLocal: 'खोडद', match: 'exact', aliases: ['khodad', 'khodd', 'खोडद', 'ಖೋಡದ್', 'খোডদ'] },
]

/**
 * Legacy names with NO safe LGD match. Dhamani exists in the Pune district only under a different
 * sub-district (4188), not in Junnar; Sherapur does not exist in the Junnar sub-district. They are migrated
 * as unlisted villages awaiting administrator review. Nothing is guessed.
 */
export const UNMATCHED_LEGACY = ['Dhamani', 'Sherapur'] as const

/**
 * Hand-entered APPROXIMATE village-centre points used by the original demo (not surveyed, not verified).
 * Keyed by LGD village code. These are the ONLY coordinates in the project; every other village has none.
 */
export const DEMO_CENTRES: Record<number, { lat: number; lng: number }> = {
  944054: { lat: 19.2096, lng: 73.875 }, 555382: { lat: 19.1262, lng: 73.9654 }, 555259: { lat: 19.2172, lng: 73.9318 },
  555272: { lat: 19.1608, lng: 74.0083 }, 555275: { lat: 19.148, lng: 74.002 }, 555402: { lat: 19.0933, lng: 74.0283 },
  555372: { lat: 19.137, lng: 73.904 }, 555395: { lat: 19.0583, lng: 74.0306 }, 555239: { lat: 19.231, lng: 73.81 }, 555388: { lat: 19.105, lng: 73.935 },
}

const norm = (s: string) => s.trim().toLowerCase()
export function findLegacyVillage(name: string | null | undefined): LegacyVillage | undefined {
  if (!name) return undefined
  const n = norm(name)
  return LEGACY_VILLAGES.find((v) => norm(v.lgdName) === n || v.aliases.some((a) => norm(a) === n))
}

/** Convert a legacy "village name only" record to an LGD place. Unknown names become unlisted places (needs review). */
export function legacyNameToPlace(name: string): Place {
  const v = findLegacyVillage(name)
  if (v) return { ...JUNNAR_BASE, villageCode: v.lgdCode, villageName: v.lgdName, villageNameLocal: v.lgdLocal, villageListed: true }
  return { ...JUNNAR_BASE, villageCode: null, villageName: name.trim(), villageNameLocal: null, villageListed: false }
}
