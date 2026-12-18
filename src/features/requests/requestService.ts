/**
 * The ONE place requests are created – used by both the browser voice call and the manual form.
 * It resolves the farmer identity (Firebase anonymous auth / local demo id) and delegates to the data store.
 */
import type { NewRequestInput, ServiceRequest } from '../../types/request'
import { authService, store } from '../../services/repositories'
import { validateNewRequest } from './requestValidation'

export const requestService = {
  async createRequest(input: NewRequestInput, requestId?: string): Promise<ServiceRequest> {
    const errors = validateNewRequest(input)
    const first = Object.values(errors)[0]
    if (first) throw new Error(first)
    const uid = await authService.getFarmerUid()
    return store.createRequest(input, uid, requestId)
  },
}
