import { legacyNameToPlace } from '../data/legacyJunnar'
import { describe, it, expect } from 'vitest'
import { createDemoBackend, memoryStorage } from '../services/repositories/demoStore'
import { answer, start, toRequestInput } from '../features/voice/ConversationEngine'
import { matchRequestsForProvider } from '../features/requests/requestMatching'
import { computeDemandGroups } from '../features/requests/demandGrouping'
import { DEMO_PROVIDER, DEMO_ADMIN } from '../data/demoData'
import type { ServiceRequest } from '../types/request'
import type { Equipment } from '../types/equipment'
import { AREA, CTX } from './fixtures'
import { StoreError } from '../services/repositories/types'

const NOW = new Date(2026, 11, 17, 10, 0, 0)
const first = <T,>(sub: (cb: (v: T) => void) => () => void) => new Promise<T>((res) => { const u = sub((v) => { queueMicrotask(() => u()); res(v) }) })

describe('end-to-end scenario (demo mode): Marathi voice request -> farmer -> provider -> admin', () => {
  it('works', async () => {
    const { store, auth } = createDemoBackend(memoryStorage(), () => NOW)

    // 1. scripted Marathi conversation (answers are what the speech adapter would return)
    let t = start('mr-IN', AREA)
    for (const a of ['जुन्नर', 'ट्रॅक्टर पाहिजे', 'नांगरणी', 'दीड एकर', 'उद्या', 'तातडीची', 'माहित नाही', 'नको']) t = answer(t.session, a, NOW, CTX)
    expect(t.kind).toBe('confirm')
    t = answer(t.session, 'हो', NOW, CTX)
    expect(t.kind).toBe('ready')

    // 2. submit through the SAME service the manual form uses
    const farmerUid = await auth.getFarmerUid()
    const created = await store.createRequest(toRequestInput(t.session, 'browser_voice'), farmerUid, 'req-fixed-1')
    expect(created).toMatchObject({ source: 'browser_voice', status: 'open', machineryType: 'tractor', operation: 'ploughing', landArea: 1.5, landUnit: 'acre', requiredDate: '2026-12-18', urgency: 'high', village: 'Junnar' })

    // idempotent retry => no duplicate
    await store.createRequest(toRequestInput(t.session, 'browser_voice'), farmerUid, 'req-fixed-1')
    const mine = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'farmer', uid: farmerUid }, cb))
    expect(mine).toHaveLength(1)
    expect(mine[0].id).toBe('req-fixed-1')

    // 3. provider sees it as a match
    const all = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'provider', uid: DEMO_PROVIDER.uid }, cb))
    const eq = await first<Equipment[]>((cb) => store.subscribeEquipment({ role: 'owner', uid: DEMO_PROVIDER.uid }, cb))
    const matches = matchRequestsForProvider(all, eq, DEMO_PROVIDER.uid)
    expect(matches.map((m) => m.request.id)).toContain('req-fixed-1')

    // community pooling picks it up together with sample Junnar/Otur tractor requests
    const groups = computeDemandGroups(all)
    expect(groups.some((g) => g.requests.some((r) => r.id === 'req-fixed-1') && g.requests.length >= 2)).toBe(true)

    // 4. two providers race for the same request: exactly one wins
    const results = await Promise.allSettled([
      store.submitQuote('req-fixed-1', { uid: DEMO_PROVIDER.uid, name: 'Patil' }, 1400, 'ok'),
      store.submitQuote('req-fixed-1', { uid: 'demo-provider-jadhav', name: 'Jadhav' }, 1300, null),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult
    expect((rejected.reason as StoreError).code).toBe('conflict')

    // 5. farmer sees the quote and accepts; provider completes; farmer rates
    let r = (await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'farmer', uid: farmerUid }, cb)))[0]
    expect(r.status).toBe('quoted')
    await store.respondToQuote('req-fixed-1', farmerUid, true)
    const winner = r.assignedProviderUid!
    await expect(store.updateServiceStatus('req-fixed-1', 'someone-else', 'scheduled')).rejects.toBeInstanceOf(StoreError)
    await store.updateServiceStatus('req-fixed-1', winner, 'scheduled')
    await expect(store.updateServiceStatus('req-fixed-1', winner, 'completed')).rejects.toBeInstanceOf(StoreError) // must pass in_progress
    await store.updateServiceStatus('req-fixed-1', winner, 'in_progress')
    await store.updateServiceStatus('req-fixed-1', winner, 'completed')
    await store.submitFeedback({ requestId: 'req-fixed-1', farmerUid, providerUid: winner, rating: 5, comment: 'Good' })

    // 6. admin sees it
    const adminView = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'admin' }, cb))
    expect(adminView.find((x) => x.id === 'req-fixed-1')?.status).toBe('completed')
    expect(adminView.filter((x) => x.isDemo).length).toBeGreaterThan(5) // seeded sample data is tagged
    expect(adminView.find((x) => x.id === 'req-fixed-1')?.isDemo).toBeUndefined() // real/user data is never tagged as sample
  })

  it('rejecting a quote re-opens the request and excludes that provider', async () => {
    const { store } = createDemoBackend(memoryStorage(), () => NOW)
    const input = { source: 'manual_web', language: 'en-IN', farmerName: null, village: 'Junnar', villageMatched: true, place: legacyNameToPlace('Junnar'), machineryType: 'tractor', operation: 'ploughing', landArea: 1, landUnit: 'acre', requiredDate: '2026-12-20', urgency: 'normal', budgetAmount: null, consentGiven: true } as const
    const r = await store.createRequest({ ...input }, 'f-x')
    await store.submitQuote(r.id, { uid: DEMO_PROVIDER.uid, name: 'Patil' }, 1000, null)
    await store.respondToQuote(r.id, 'f-x', false)
    const [again] = await first<ServiceRequest[]>((cb) => store.subscribeRequests({ role: 'farmer', uid: 'f-x' }, cb))
    expect(again).toMatchObject({ status: 'open', assignedProviderUid: null })
    expect(again.declinedProviderUids).toContain(DEMO_PROVIDER.uid)
    await expect(store.submitQuote(r.id, { uid: DEMO_PROVIDER.uid, name: 'Patil' }, 900, null)).rejects.toBeInstanceOf(StoreError)
  })

  it('pending providers cannot quote or list machinery; invalid requests are rejected', async () => {
    const { store, auth } = createDemoBackend(memoryStorage(), () => NOW)
    await expect(store.submitQuote('demo-req-1', { uid: 'demo-provider-pending1', name: 'x' }, 100, null)).rejects.toMatchObject({ code: 'permission' })
    await expect(store.createRequest({ village: '' } as any, 'f')).rejects.toMatchObject({ code: 'invalid' })
    await auth.login(DEMO_ADMIN.email, DEMO_ADMIN.password)
    await expect(auth.login(DEMO_ADMIN.email, 'wrong')).rejects.toBeInstanceOf(StoreError)
    await store.setApproval('demo-provider-pending1', 'approved')
    await expect(store.submitQuote('demo-req-4', { uid: 'demo-provider-pending1', name: 'x' }, 100, null)).resolves.toBeUndefined()
  })
})
