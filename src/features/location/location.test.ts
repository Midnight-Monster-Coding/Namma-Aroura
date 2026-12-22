import { describe, it, expect, beforeAll, beforeEach } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { clearLocationCache, getDistrictVillages, getMeta, getStateIndex, getStates, getVillages, setLocationFetcher, verifyChain, cacheSize, DatasetError } from './locationService'
import { editDistance, matchVillage, normName, phoneticKey, rankSearch } from './search'
import { isValidPlaceShape, sameVillage, samePlace, areaCoverage, bestCoverage, demoCentre, villageArea } from './place'
import { LEGACY_VILLAGES, JUNNAR_BASE, UNMATCHED_LEGACY, legacyNameToPlace, DEMO_CENTRES } from '../../data/legacyJunnar'
import { migrateEquipment, migrateRequest } from './migration'
import { toVillage, type Place } from './types'

const ROOT = join(process.cwd(), 'public/data/locations')
const fsFetch = async (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))
let fetchCount = 0
beforeAll(() => { if (!existsSync(join(ROOT, 'meta.json'))) throw new Error('LGD dataset missing: run `npm run import:lgd -- --input <villages.csv>` (see docs/LOCATION_DATA.md)') })
beforeEach(() => { fetchCount = 0; setLocationFetcher(async (p) => { fetchCount++; return fsFetch(p) }) })

describe('imported LGD dataset (public/data/locations)', () => {
  it('records provenance and reconciles its own counts', async () => {
    const m = await getMeta()
    expect(m.validation.countsReconcile).toBe(true)
    expect(m.sourceSha256).toMatch(/^[0-9a-f]{64}$/); expect(m.attribution).toMatch(/Local Government Directory/); expect(m.datasetVersion).toBeTruthy()
    expect(m.villagesImported).toBeGreaterThan(600_000)
    expect(Object.values(m.validation.problems).every((n) => n === 0)).toBe(true)
  })
  it('represents every State/UT present in the supplied file, with correct totals', async () => {
    const states = await getStates(); const m = await getMeta()
    expect(states).toHaveLength(m.statesAndUTs)
    expect(states.reduce((n, s) => n + s.villages, 0)).toBe(m.villagesImported)
    const names = states.map((s) => s.name)
    for (const must of ['Maharashtra', 'Karnataka', 'West Bengal', 'Tamil Nadu', 'Uttar Pradesh', 'Jammu and Kashmir', 'Ladakh']) expect(names.some((n) => n.toLowerCase().includes(must.toLowerCase())), must).toBe(true)
    expect(new Set(states.map((s) => s.code)).size).toBe(states.length)
  })
  it('KNOWN GAP: the supplied export has no Chandigarh (LGD code 4), so the app reports it instead of pretending to be complete', async () => {
    const states = await getStates()
    expect(states.some((s) => s.code === 4)).toBe(false)
  })
  it('districts sit under the right state, sub-districts under the right district, villages under the right sub-district', async () => {
    const mh = await getStateIndex(27)
    expect(mh.name).toBe('Maharashtra')
    const pune = mh.districts.find((d) => d.code === 490)!
    expect(pune.name).toBe('Pune')
    expect(pune.subDistricts.find((s) => s.code === 4187)!.name).toBe('Junnar')
    const v = await getVillages(27, 490, 4187)
    expect(v.length).toBe(pune.subDistricts.find((s) => s.code === 4187)!.villages)
    expect(v.find((x) => x.code === 555259)).toMatchObject({ name: 'Otur', local: 'ओतूर' })
    // a Karnataka district is NOT inside Maharashtra
    expect(mh.districts.some((d) => d.name === 'Dharwad')).toBe(false)
    expect((await getStateIndex(29)).districts.some((d) => d.name === 'Dharwad')).toBe(true)
  })
  it('same-named villages in different districts/states have different LGD codes and never collide', async () => {
    const states = await getStates(); const seen = new Map<string, Place[]>()
    for (const s of states.filter((x) => [27, 29, 9, 23, 8].includes(x.code))) {
      const idx = await getStateIndex(s.code)
      for (const d of idx.districts.slice(0, 12)) {
        for (const [sub, list] of await getDistrictVillages(s.code, d.code)) {
          const sd = d.subDistricts.find((x) => x.code === sub)!
          for (const v of list) if (v.name === 'Rampur' || v.name === 'Shivapur' || v.name === 'Wadgaon') {
            const p: Place = { stateCode: s.code, stateName: s.name, districtCode: d.code, districtName: d.name, subDistrictCode: sub, subDistrictName: sd.name, villageCode: v.code, villageName: v.name, villageListed: true }
            seen.set(v.name, [...(seen.get(v.name) ?? []), p])
          }
        }
      }
    }
    const dup = [...seen.values()].find((l) => l.length >= 2)!
    expect(dup, 'expected at least one repeated village name across the sample').toBeTruthy()
    for (let i = 0; i < dup.length; i++) for (let j = i + 1; j < dup.length; j++) { expect(dup[i].villageCode).not.toBe(dup[j].villageCode); expect(sameVillage(dup[i], dup[j])).toBe(false); expect(samePlace(dup[i], dup[j])).toBe(false) }
  })
  it('village codes are globally unique inside a sampled state', async () => {
    const all = await getDistrictVillages(29, 536)
    const codes = [...all.values()].flat().map((v) => v.code)
    expect(new Set(codes).size).toBe(codes.length)
  })
  it('loads lazily and caches: one request per file, nothing loaded until asked', async () => {
    expect(cacheSize()).toBe(0)
    await getStateIndex(27); await getStateIndex(27); await Promise.all([getVillages(27, 490, 4187), getVillages(27, 490, 4188)])
    expect(fetchCount).toBe(2) // index + the single district file
  })
  it('reports a dataset failure as DatasetError (UI shows a retry message, never an endless spinner)', async () => {
    setLocationFetcher(async () => { throw new Error('offline') })
    await expect(getStates()).rejects.toBeInstanceOf(DatasetError)
  })
  it('verifyChain accepts real chains and rejects crossed-up codes', async () => {
    expect(await verifyChain({ stateCode: 27, districtCode: 490, subDistrictCode: 4187, villageCode: 555259 })).toBe(true)
    expect(await verifyChain({ stateCode: 29, districtCode: 490, subDistrictCode: 4187, villageCode: 555259 })).toBe(false)
    expect(await verifyChain({ stateCode: 27, districtCode: 490, subDistrictCode: 4187, villageCode: 1 })).toBe(false)
  })
  it('largest district file stays small enough for phones', () => {
    // Pune is among the larger districts; file size is a proxy for the per-selection download
    const bytes = readFileSync(join(ROOT, '27/490.json')).length
    expect(bytes).toBeLessThan(400_000)
  })
})

describe('legacy Junnar migration only uses codes that really exist in LGD', () => {
  it('every mapped legacy village exists in the Junnar sub-district with the stated name', async () => {
    const v = await getVillages(JUNNAR_BASE.stateCode, JUNNAR_BASE.districtCode, JUNNAR_BASE.subDistrictCode)
    for (const l of LEGACY_VILLAGES) expect(v.find((x) => x.code === l.lgdCode), l.id).toMatchObject({ name: l.lgdName, local: l.lgdLocal })
    for (const code of Object.keys(DEMO_CENTRES)) expect(LEGACY_VILLAGES.some((l) => l.lgdCode === Number(code))).toBe(true)
  })
  it('names with no safe match become unlisted places needing review (Dhamani, Sherapur)', async () => {
    const v = await getVillages(JUNNAR_BASE.stateCode, JUNNAR_BASE.districtCode, JUNNAR_BASE.subDistrictCode)
    for (const n of UNMATCHED_LEGACY) {
      expect(v.some((x) => normName(x.name) === normName(n))).toBe(false)
      expect(legacyNameToPlace(n)).toMatchObject({ villageCode: null, villageListed: false, villageName: n })
    }
    expect(legacyNameToPlace('Alephata')).toMatchObject({ villageCode: 555272, villageName: 'Alefata', villageListed: true })
  })
  it('migrates old records without dropping anything and normalises the retired status', () => {
    const old = { id: 'x', village: 'Otur', villageMatched: true, status: 'reviewing', farmerUid: 'f' } as never
    const m = migrateRequest(old)
    expect(m.place?.villageCode).toBe(555259); expect(m.status).toBe('open'); expect(m.farmerUid).toBe('f')
    const e = migrateEquipment({ id: 'e', village: 'Junnar', serviceVillages: ['Otur', 'Sherapur'] } as never)
    expect(e.serviceAreas!.map((a) => a.villageCode)).toEqual([555259, null])
  })
})

describe('place model', () => {
  const p = legacyNameToPlace('Otur')
  it('validates shape: listed needs a code, unlisted must have null', () => {
    expect(isValidPlaceShape(p)).toBe(true)
    expect(isValidPlaceShape({ ...p, villageCode: null })).toBe(false)
    expect(isValidPlaceShape({ ...p, villageListed: false })).toBe(false)
    expect(isValidPlaceShape({ ...p, villageCode: null, villageListed: false })).toBe(true)
    expect(isValidPlaceShape({ ...p, districtCode: '490' })).toBe(false)
    expect(isValidPlaceShape(null)).toBe(false)
  })
  it('service-area coverage uses codes (village > sub-district > district), never names', () => {
    const base = { stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune' }
    expect(areaCoverage({ ...base, level: 'village', subDistrictCode: 4187, subDistrictName: 'Junnar', villageCode: 555259, villageName: 'Otur' }, p)).toBe(3)
    expect(areaCoverage({ ...base, level: 'subDistrict', subDistrictCode: 4187, subDistrictName: 'Junnar', villageCode: null, villageName: null }, p)).toBe(2)
    expect(areaCoverage({ ...base, level: 'district', subDistrictCode: null, subDistrictName: null, villageCode: null, villageName: null }, p)).toBe(1)
    expect(areaCoverage({ ...base, districtCode: 999, level: 'district', subDistrictCode: null, subDistrictName: null, villageCode: null, villageName: null }, p)).toBe(0)
    // same village NAME in another sub-district does not match
    expect(areaCoverage({ ...base, level: 'village', subDistrictCode: 4188, subDistrictName: 'Other', villageCode: 123, villageName: 'Otur' }, p)).toBe(0)
    expect(bestCoverage([villageArea(p)], p)).toBe(3)
  })
  it('coordinates exist only for the ten hand-entered demo centres', () => {
    expect(demoCentre(p)).not.toBeNull()
    expect(demoCentre({ ...p, villageCode: 1 })).toBeNull(); expect(demoCentre({ ...p, villageCode: null, villageListed: false })).toBeNull()
  })
})

describe('search and village matching', () => {
  const v = (name: string, code: number, local = '') => toVillage([code, name, local, 0, 0, ''])
  const list = [v('Narayangaon', 1, 'नारायणगांव'), v('Otur', 2, 'ओतूर'), v('Ale', 3, 'आळे'), v('Alefata', 4), v('Wadgaon', 5), v('Wadgaon', 6)]
  it('normalises case/diacritics and ranks prefix above substring', () => {
    expect(normName('  Pimpalgaon-Joga ')).toBe('pimpalgaon joga'); expect(normName('Mālegaon')).toBe('malegaon')
    expect(rankSearch(list, 'al', (x) => [x.name]).map((x) => x.name)).toEqual(['Ale', 'Alefata'])
    expect(rankSearch(list, 'ओतू', (x) => [x.name, x.local]).map((x) => x.name)).toEqual(['Otur']) // local-language search
  })
  it('matches exact local-script names and close spellings, best first', () => {
    expect(matchVillage(list, ['ओतूर'])[0]).toMatchObject({ how: 'exact', village: { code: 2 } })
    expect(matchVillage(list, ['narayangav'])[0].village.code).toBe(1)
    expect(matchVillage(list, ['Narayan gaon'])[0].village.code).toBe(1)
    expect(editDistance('otur', 'otar', 2)).toBe(1); expect(phoneticKey('Narayangaon')).toBe(phoneticKey('Narayangav'))
  })
  it('returns ALL same-named villages so the caller must ask, and nothing for unrelated names', () => {
    expect(matchVillage(list, ['Wadgaon']).map((c) => c.village.code).sort()).toEqual([5, 6])
    expect(matchVillage(list, ['Atlantis'])).toEqual([])
    expect(matchVillage(list, [''])).toEqual([])
  })
})
