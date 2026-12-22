/**
 * Lazy, cached access to the static LGD files in /data/locations (see scripts/import-lgd.mjs).
 * Nothing here ever downloads more than one district file at a time, and every file is fetched once.
 */
import type { DatasetMeta, DistrictFile, StateIndex, StateSummary, Village } from './types'
import { toVillage } from './types'

export type Fetcher = (path: string) => Promise<unknown>

export class DatasetError extends Error {
  constructor(public path: string, cause?: unknown) { super(`Location dataset unavailable: ${path}`); this.cause = cause }
}

const base = () => {
  try { return `${(import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'}data/locations/` } catch { return '/data/locations/' }
}

const defaultFetcher: Fetcher = async (path) => {
  const res = await fetch(base() + path)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

let fetcher: Fetcher = defaultFetcher
const done = new Map<string, unknown>()
const inflight = new Map<string, Promise<unknown>>()

/** Tests inject a file-system fetcher; apps never call this. */
export function setLocationFetcher(f: Fetcher | null) { fetcher = f ?? defaultFetcher; clearLocationCache() }
export function clearLocationCache() { done.clear(); inflight.clear() }
export const cacheSize = () => done.size

async function get<T>(path: string): Promise<T> {
  if (done.has(path)) return done.get(path) as T
  let p = inflight.get(path) as Promise<T> | undefined
  if (!p) {
    p = fetcher(path).then((v) => { done.set(path, v); inflight.delete(path); return v as T }, (e) => { inflight.delete(path); throw new DatasetError(path, e) })
    inflight.set(path, p)
  }
  return p
}

export const getMeta = () => get<DatasetMeta>('meta.json')
export const getStates = () => get<StateSummary[]>('states.json')
export const getStateIndex = (stateCode: number) => get<StateIndex>(`${stateCode}/index.json`)

/** Villages of ONE sub-district (downloads that district's file the first time). */
export async function getVillages(stateCode: number, districtCode: number, subDistrictCode: number): Promise<Village[]> {
  const f = await get<DistrictFile>(`${stateCode}/${districtCode}.json`)
  return (f.subDistricts[String(subDistrictCode)] ?? []).map(toVillage)
}
export async function getDistrictVillages(stateCode: number, districtCode: number): Promise<Map<number, Village[]>> {
  const f = await get<DistrictFile>(`${stateCode}/${districtCode}.json`)
  return new Map(Object.entries(f.subDistricts).map(([k, v]) => [Number(k), v.map(toVillage)]))
}

/** Verifies that a place's codes form a real State→District→Sub-district(→Village) chain in the directory. */
export async function verifyChain(p: { stateCode: number; districtCode: number; subDistrictCode: number; villageCode?: number | null }): Promise<boolean> {
  try {
    const idx = await getStateIndex(p.stateCode)
    const d = idx.districts.find((x) => x.code === p.districtCode)
    const s = d?.subDistricts.find((x) => x.code === p.subDistrictCode)
    if (!s) return false
    if (p.villageCode == null) return true
    return (await getVillages(p.stateCode, p.districtCode, p.subDistrictCode)).some((v) => v.code === p.villageCode)
  } catch { return false }
}
