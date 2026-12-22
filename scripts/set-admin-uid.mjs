#!/usr/bin/env node
/** Usage: npm run rules:set-admin -- <FIREBASE_AUTH_UID>   (or set VITE_ADMIN_UID in .env.local and run with no argument) */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
const PLACEHOLDER = 'REPLACE_WITH_ADMIN_UID'
let uid = process.argv[2]
if (!uid && existsSync('.env.local')) uid = (readFileSync('.env.local', 'utf8').match(/^VITE_ADMIN_UID=(.+)$/m) || [])[1]?.trim()
if (!uid || uid === PLACEHOLDER || !/^[A-Za-z0-9]{20,40}$/.test(uid)) {
  console.error('Give the administrator\'s Firebase Auth UID (28 characters from Firebase console -> Authentication -> Users).')
  process.exit(1)
}
let rules = readFileSync('firestore.rules', 'utf8')
const current = (rules.match(/uid\(\) in \['([^']+)'\]/) || [])[1]
if (!current) { console.error('Could not find the isAdmin() list in firestore.rules'); process.exit(1) }
rules = rules.replace(`uid() in ['${current}']`, `uid() in ['${uid}']`)
writeFileSync('firestore.rules', rules)
console.log(`firestore.rules now authorises admin UID ${uid.slice(0, 4)}…${uid.slice(-4)}. Deploy with: firebase deploy --only firestore:rules`)
