/** LGD = Local Government Directory (Government of India). Codes are the ONLY reliable identifiers. */

export interface StateSummary { code: number; name: string; districts: number; subDistricts: number; villages: number; inhabited: number }
export interface SubDistrictSummary { code: number; name: string; villages: number }
export interface DistrictSummary { code: number; name: string; subDistricts: SubDistrictSummary[] }
export interface StateIndex { code: number; name: string; districts: DistrictSummary[] }

export const VILLAGE_STATUS = { Inhabited: 0, Uninhabited: 1, Forest: 2 } as const
export const VILLAGE_CATEGORY = { Rural: 0, Urban: 1, Both: 2, Unmapped: 3 } as const

/** Raw row as stored in the static files: [code, nameEn, nameLocal, status, category, census2011]. */
export type VillageTuple = [number, string, string, number, number, string]
export interface Village { code: number; name: string; local: string; status: number; category: number; census2011: string }
export interface DistrictFile { stateCode: number; districtCode: number; subDistricts: Record<string, VillageTuple[]> }

export interface DatasetMeta {
  datasetName: string; attribution: string; sourceFile: string; sourceSha256: string
  exportDateFromFilename: string | null; importedAt: string; datasetVersion: string
  rowsRead: number; villagesImported: number; inhabitedVillages: number; statesAndUTs: number; districts: number; subDistricts: number
  validation: { countsReconcile: boolean; problems: Record<string, number> }
  notes: string[]
}

/**
 * The administrative place stored with requests, equipment and provider service areas.
 * `villageCode` is null ONLY when the farmer reported a village that is not in the directory
 * (`villageListed === false`); such records need administrator review and must never be pooled by name alone.
 */
export interface Place {
  stateCode: number; stateName: string
  districtCode: number; districtName: string
  subDistrictCode: number; subDistrictName: string
  villageCode: number | null
  villageName: string
  villageNameLocal?: string | null
  villageListed: boolean
}

/** A service area may be a whole district, a sub-district or one village. */
export type AreaLevel = 'district' | 'subDistrict' | 'village'
export interface ServiceArea {
  level: AreaLevel
  stateCode: number; stateName: string
  districtCode: number; districtName: string
  subDistrictCode: number | null; subDistrictName: string | null
  villageCode: number | null; villageName: string | null
}

export const toVillage = (t: VillageTuple): Village => ({ code: t[0], name: t[1], local: t[2], status: t[3], category: t[4], census2011: t[5] })
export const isInhabited = (v: Village) => v.status === 0
export const STATUS_TEXT = ['Inhabited', 'Un-inhabited', 'Forest'] as const
export const CATEGORY_TEXT = ['Rural', 'Urban', 'Rural and urban', 'Unmapped'] as const
