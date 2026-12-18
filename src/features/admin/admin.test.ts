import { describe, it, expect } from 'vitest'
import { computeMetrics, demandByCategory, demandVsSupply, requestsByVillage, monthlyActivity, urgencyDistribution } from './adminService'
import { buildDemoSeed } from '../../data/demoData'

const NOW = new Date(2026, 11, 17, 10)
const seed = buildDemoSeed(NOW)
const providers = seed.profiles.filter((p) => p.role === 'provider')

describe('admin analytics', () => {
  it('metrics are derived from the data', () => {
    const m = computeMetrics(seed.requests, seed.equipment, providers, NOW)
    expect(m.totalRequests).toBe(seed.requests.length)
    expect(m.completedServices).toBe(seed.requests.filter((r) => r.status === 'completed').length)
    expect(m.registeredProviders).toBe(2)
    expect(m.pendingProviders).toBe(2)
    expect(m.emergencyRequests).toBe(1)
    expect(m.activeListings).toBe(seed.equipment.filter((e) => e.availabilityStatus === 'available').length)
    expect(computeMetrics([], [], [], NOW).totalRequests).toBe(0)
  })
  it('charts', () => {
    expect(demandByCategory(seed.requests).find((x) => x.id === 'tractor')!.requests).toBeGreaterThan(2)
    const dvs = demandVsSupply(seed.requests, seed.equipment)
    expect(dvs.find((x) => x.id === 'harvester')).toMatchObject({ supply: 1 })
    expect(requestsByVillage(seed.requests)[0].requests).toBeGreaterThanOrEqual(requestsByVillage(seed.requests).at(-1)!.requests)
    expect(monthlyActivity(seed.requests, 6, NOW)).toHaveLength(6)
    expect(urgencyDistribution(seed.requests).reduce((s, x) => s + x.value, 0)).toBe(seed.requests.filter((r) => r.status !== 'cancelled').length)
  })
  it('suspended providers do not count as supply', () => {
    const eq = seed.equipment.map((e) => ({ ...e, ownerApproved: false }))
    expect(computeMetrics(seed.requests, eq, providers, NOW).activeListings).toBe(0)
  })
})
