import type { AreaCtx } from '../features/voice/ConversationEngine'
import type { Village } from '../features/location/types'
import { LEGACY_VILLAGES } from '../data/legacyJunnar'

/** Real LGD hierarchy of Junnar (Maharashtra / Pune / Junnar) used by engine tests. */
export const AREA: AreaCtx = { stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar' }

/** Real LGD villages of that sub-district (codes verified in location.test.ts) plus two deliberate same-name duplicates. */
export const VILLAGES: Village[] = [
  ...LEGACY_VILLAGES.map((v) => ({ code: v.lgdCode, name: v.lgdName, local: v.lgdLocal, status: 0, category: 0, census2011: '' })),
  { code: 900001, name: 'Wadgaon', local: '', status: 0, category: 0, census2011: '' },
  { code: 900002, name: 'Wadgaon', local: '', status: 0, category: 0, census2011: '' },
]
export const CTX = { villages: VILLAGES }
