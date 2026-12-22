import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { ALL_LANGUAGE_IDS } from '../i18n/languages/registry'

const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8')
const code = rules.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n')

/** Static checks that run in `npm test`. Behavioural rules tests need the emulator: see rules-tests/ (not executed in CI here). */
describe('firestore.rules (static checks)', () => {
  it('accepts exactly the languages in the LanguageRegistry', () => {
    const m = /d\.language in \[([^\]]+)\]/.exec(code)!
    const ids = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]).sort()
    expect(ids).toEqual([...ALL_LANGUAGE_IDS].sort())
  })
  it('validates the LGD place on requests, equipment and profiles', () => {
    expect(code).toContain('function validPlace')
    expect(code).toMatch(/validPlace\(d\.place\)/); expect(code).toMatch(/validPlace\(request\.resource\.data\.place\)/)
    expect(code).toMatch(/d\.villageMatched == d\.place\.villageListed/); expect(code).toMatch(/d\.placeReview == \(d\.place\.villageListed \? null : 'pending'\)/)
    expect(code).toMatch(/villageListed == false && p\.villageCode == null/)
  })
  it('only the admin can review a pending unlisted village', () => {
    expect(code).toMatch(/isAdmin\(\) && resource\.data\.get\('placeReview', null\) == 'pending'/)
  })
  it('has no open catch-all and still gates providers on approval and users on self-approval', () => {
    expect(code).not.toMatch(/allow\s+[^:]*:\s*if\s+true/)
    // Firestore denies anything not matched, so the safe state is: no wildcard match block that could grant access
    expect(code).not.toMatch(/match \/\{[a-zA-Z]+=\*\*\}/)
    expect(code).toContain('isApprovedProvider()')
    expect(code).toMatch(/approvalStatus/)
  })
  it('the village directory is no longer stored in or read from Firestore', () => {
    expect(code).not.toContain('villageCenters')
  })
  it('the placeholder admin UID is the ONLY thing standing between this file and deployment (guard script blocks deploy)', () => {
    const guard = readFileSync(join(process.cwd(), 'scripts/check-rules.mjs'), 'utf8'); expect(guard).toContain('REPLACE_WITH_ADMIN_UID')
    const fb = JSON.parse(readFileSync(join(process.cwd(), 'firebase.json'), 'utf8')); expect(fb.firestore.predeploy.join(' ')).toContain('check-rules')
  })
})

describe('secrets hygiene', () => {
  it('.gitignore keeps env files and service-account keys out of git', () => {
    const gi = readFileSync(join(process.cwd(), '.gitignore'), 'utf8')
    const lines = gi.split('\n').map((l) => l.trim())
    for (const p of ['.env', '.env.local', 'serviceAccount*.json', '*-firebase-adminsdk-*.json']) expect(lines, p).toContain(p)
  })
  it('no Gemini/API key or service-account material appears in the source tree', async () => {
    const { execSync } = await import('node:child_process')
    const out = execSync(`grep -RIlE "AIza[0-9A-Za-z_-]{30,}|AQ\\.Ab8[0-9A-Za-z_-]{10,}|BEGIN (RSA )?PRIVATE KEY|\\"private_key\\"" src scripts public/index.html index.html docs README.md setup.md rules-tests firebase.json firestore.rules 2>/dev/null || true`, { cwd: process.cwd() }).toString().trim()
    expect(out).toBe('')
  })
})
