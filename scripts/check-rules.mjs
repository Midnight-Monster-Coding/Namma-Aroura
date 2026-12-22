#!/usr/bin/env node
/** Pre-deploy guard (wired into firebase.json "predeploy"): refuse to deploy rules that still contain the placeholder or an open catch-all. */
import { readFileSync } from 'node:fs'
const raw = readFileSync('firestore.rules', 'utf8')
const rules = raw.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n') // ignore comments
const problems = []
if (raw.split('\n').some((l) => !l.trim().startsWith('//') && l.includes('REPLACE_WITH_ADMIN_UID'))) problems.push('firestore.rules still contains REPLACE_WITH_ADMIN_UID – run: npm run rules:set-admin -- <ADMIN_UID>')
if (/allow\s+(read|write|read,\s*write)\s*:\s*if\s+true/.test(rules)) problems.push('firestore.rules contains an open "if true" rule')
if (problems.length) { console.error('\nRules check failed:\n - ' + problems.join('\n - ') + '\n'); process.exit(1) }
console.log('Rules check passed.')
