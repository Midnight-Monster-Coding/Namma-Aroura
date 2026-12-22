#!/usr/bin/env node
/**
 * OPTIONAL one-off migration for Firestore documents written before the LGD upgrade.
 *
 * The app already reads old documents correctly (it derives a `place` on read, see src/features/location/migration.ts),
 * so running this is not required. Run it only if you want the stored data itself to carry LGD codes
 * (needed for server-side queries by district etc.).
 *
 *   npm i --no-save firebase-admin
 *   GOOGLE_APPLICATION_CREDENTIALS=/secure/path/serviceAccount.json node scripts/migrate-firestore-places.mjs --dry-run
 *   GOOGLE_APPLICATION_CREDENTIALS=...                              node scripts/migrate-firestore-places.mjs --apply
 *
 * Never put the service-account file inside this repository (.gitignore blocks the usual names anyway).
 * Only the 10 Junnar villages whose LGD codes were verified against the LGD export are mapped; everything else becomes an
 * UNLISTED village with placeReview:'pending' for an administrator to check. Nothing is guessed.
 */
const apply = process.argv.includes('--apply')
if (!apply && !process.argv.includes('--dry-run')) { console.error('Pass --dry-run or --apply'); process.exit(2) }
const { initializeApp, applicationDefault } = await import('firebase-admin/app')
const { getFirestore } = await import('firebase-admin/firestore')
initializeApp({ credential: applicationDefault() })
const db = getFirestore()

const BASE = { stateCode: 27, stateName: 'Maharashtra', districtCode: 490, districtName: 'Pune', subDistrictCode: 4187, subDistrictName: 'Junnar' }
// verified against the LGD export dated 2026-12-08 (see src/data/legacyJunnar.ts and location.test.ts)
const V = { junnar: [944054, 'Junnar', 'जुन्नर'], narayangaon: [555382, 'Narayangaon', 'नारायणगांव'], otur: [555259, 'Otur', 'ओतूर'], alephata: [555272, 'Alefata', 'आळेफाटा'], alefata: [555272, 'Alefata', 'आळेफाटा'], ale: [555275, 'Ale', 'आळे'], belhe: [555402, 'Belhe', 'बेल्हे'], ozar: [555372, 'Ozar', 'ओझर'], rajuri: [555395, 'Rajuri', 'राजूरी'], 'pimpalgaon joga': [555239, 'Pimpalgaon Joga', 'पिंपळगाव जोगा'], khodad: [555388, 'Khodad', 'खोडद'] }
const placeFor = (name) => { const v = V[String(name ?? '').trim().toLowerCase()]; return v ? { ...BASE, villageCode: v[0], villageName: v[1], villageNameLocal: v[2], villageListed: true } : { ...BASE, villageCode: null, villageName: String(name ?? '').trim() || 'Unknown', villageNameLocal: null, villageListed: false } }
const area = (p) => ({ level: 'village', stateCode: p.stateCode, stateName: p.stateName, districtCode: p.districtCode, districtName: p.districtName, subDistrictCode: p.subDistrictCode, subDistrictName: p.subDistrictName, villageCode: p.villageCode, villageName: p.villageName })

let n = 0
async function run(col, patch) {
  const snap = await db.collection(col).get()
  for (const d of snap.docs) {
    const data = d.data(); if (data.place) continue
    const u = patch(data); if (!u) continue; n++
    console.log(apply ? 'update' : 'would update', col, d.id, JSON.stringify(u).slice(0, 120))
    if (apply) await d.ref.update(u)
  }
}
await run('serviceRequests', (r) => { const p = placeFor(r.village); return { place: p, village: p.villageName, villageMatched: p.villageListed, placeReview: p.villageListed ? null : 'pending', ...(r.status === 'reviewing' ? { status: 'open' } : {}) } })
await run('equipment', (e) => { const p = placeFor(e.village); return { place: p, village: p.villageName, serviceAreas: (e.serviceVillages ?? []).map((x) => area(placeFor(x))) } })
await run('users', (u) => { if (u.role !== 'provider') return null; const p = placeFor(u.village); return { place: p, serviceAreas: String(u.serviceArea ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((x) => area(placeFor(x))) } })
console.log(`${apply ? 'Updated' : 'Would update'} ${n} documents.`)
