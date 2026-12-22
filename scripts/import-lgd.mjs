#!/usr/bin/env node
/**
 * LGD village directory importer.
 *
 *   node scripts/import-lgd.mjs --input path/to/villages.DDMonYYYY.csv [--out public/data/locations]
 *
 * Input: the official "Villages" CSV exported from https://lgdirectory.gov.in (Download Directory ->
 * "Village wise" ). The portal protects the download with a CAPTCHA – this script NEVER automates or
 * bypasses it; download the file by hand and pass it with --input.
 *
 * Output (static JSON, safe for Firebase Hosting / Cloudflare Pages):
 *   meta.json                    provenance + validation report
 *   states.json                  every State/UT present in the file (with counts)
 *   <stateCode>/index.json       districts -> sub-districts for that state (with village counts)
 *   <stateCode>/<districtCode>.json   villages of one district, grouped by sub-district
 *
 * Village row layout (array, to keep files small):
 *   [villageCode, nameEn, nameLocal|"", status, category, census2011Code|""]
 *   status:   0 Inhabited | 1 Un-inhabited | 2 Forest
 *   category: 0 Rural | 1 Urban | 2 Both | 3 Unmapped
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync, statSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const args = process.argv.slice(2)
const arg = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : d }
const input = arg('input')
const out = resolve(arg('out', 'public/data/locations'))
if (!input) { console.error('Usage: node scripts/import-lgd.mjs --input <villages.csv> [--out public/data/locations]'); process.exit(2) }

const REQUIRED = ['District Code', 'District Name (In English)', 'Sub-District Code', 'Sub-District Name (In English)', 'Village Code', 'Village Name (In English)', 'Village Name (In Local)', 'Village Category', 'Village Status', 'Census 2011 Code', 'State Code', 'State Name(In English)']

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF). */
function* parseCsv(text) {
  let row = [], field = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (q) {
      if (c === 34) { if (text.charCodeAt(i + 1) === 34) { field += '"'; i++ } else q = false } else field += text[i]
    } else if (c === 34) q = true
    else if (c === 44) { row.push(field); field = '' }
    else if (c === 10 || c === 13) {
      if (c === 13 && text.charCodeAt(i + 1) === 10) i++
      row.push(field); field = ''
      if (row.length > 1 || row[0] !== '') yield row
      row = []
    } else field += text[i]
  }
  if (field !== '' || row.length) { row.push(field); yield row }
}

const raw = readFileSync(input)
const sha256 = createHash('sha256').update(raw).digest('hex')
let text = raw.toString('utf8'); if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
const it = parseCsv(text)
const header = it.next().value.map((h) => h.trim())
const missing = REQUIRED.filter((c) => !header.includes(c))
if (missing.length) { console.error('Missing required columns:', missing.join(', ')); process.exit(1) }
const ix = Object.fromEntries(header.map((h, i) => [h, i]))
const STATUS = { inhabitant: 0, inhabited: 0, 'un-inhabitant': 1, 'un-inhabited': 1, uninhabited: 1, forest: 2 }
const CATEGORY = { rural: 0, urban: 1, both: 2, unmapped: 3 }

const states = new Map() // code -> {code,name,districts:Map}
const seenVillage = new Set()
const problems = { blankRequired: 0, duplicateVillageCodes: 0, unknownStatus: 0, unknownCategory: 0, nonNumericCodes: 0, nameChangedAcrossRows: 0 }
let total = 0
const clean = (s) => (s ?? '').replace(/\s+/g, ' ').trim()

for (const r of it) {
  if (r.length < header.length - 1) continue
  total++
  const sc = clean(r[ix['State Code']]), sn = clean(r[ix['State Name(In English)']])
  const dc = clean(r[ix['District Code']]), dn = clean(r[ix['District Name (In English)']])
  const bc = clean(r[ix['Sub-District Code']]), bn = clean(r[ix['Sub-District Name (In English)']])
  const vc = clean(r[ix['Village Code']]), vn = clean(r[ix['Village Name (In English)']])
  if (!sc || !sn || !dc || !dn || !bc || !bn || !vc || !vn) { problems.blankRequired++; continue }
  if (![sc, dc, bc, vc].every((x) => /^\d+$/.test(x))) { problems.nonNumericCodes++; continue }
  if (seenVillage.has(vc)) { problems.duplicateVillageCodes++; continue }
  seenVillage.add(vc)
  const st = STATUS[clean(r[ix['Village Status']]).toLowerCase()]
  const ca = CATEGORY[clean(r[ix['Village Category']]).toLowerCase()]
  if (st === undefined) { problems.unknownStatus++ }
  if (ca === undefined) { problems.unknownCategory++ }
  let S = states.get(sc); if (!S) states.set(sc, (S = { code: +sc, name: sn, districts: new Map() }))
  else if (S.name !== sn) problems.nameChangedAcrossRows++
  let D = S.districts.get(dc); if (!D) S.districts.set(dc, (D = { code: +dc, name: dn, subs: new Map() }))
  let B = D.subs.get(bc); if (!B) D.subs.set(bc, (B = { code: +bc, name: bn, villages: [] }))
  B.villages.push([+vc, vn, clean(r[ix['Village Name (In Local)']]), st ?? 0, ca ?? 3, clean(r[ix['Census 2011 Code']])])
}

rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true })
const w = (p, o) => writeFileSync(p, JSON.stringify(o))
const byName = (a, b) => a.name.localeCompare(b.name, 'en')
const stateList = []
let dCount = 0, sCount = 0, vCount = 0, inhabited = 0, withLocal = 0
for (const S of [...states.values()].sort((a, b) => a.code - b.code)) {
  const dir = join(out, String(S.code)); mkdirSync(dir, { recursive: true })
  const districts = []; let sv = 0, sInh = 0, sSubs = 0
  for (const D of [...S.districts.values()].sort(byName)) {
    const subs = [...D.subs.values()].sort(byName)
    const file = {}
    for (const B of subs) {
      B.villages.sort((a, b) => a[1].localeCompare(b[1], 'en') || a[0] - b[0])
      file[B.code] = B.villages
      for (const v of B.villages) { vCount++; sv++; if (v[3] === 0) { inhabited++; sInh++ } if (v[2]) withLocal++ }
    }
    w(join(dir, `${D.code}.json`), { stateCode: S.code, districtCode: D.code, subDistricts: file })
    districts.push({ code: D.code, name: D.name, subDistricts: subs.map((B) => ({ code: B.code, name: B.name, villages: B.villages.length })) })
    dCount++; sSubs += subs.length; sCount += subs.length
  }
  w(join(dir, 'index.json'), { code: S.code, name: S.name, districts })
  stateList.push({ code: S.code, name: S.name, districts: districts.length, subDistricts: sSubs, villages: sv, inhabited: sInh })
}
w(join(out, 'states.json'), stateList)

// ---- validation: re-read what we wrote and reconcile counts
let reread = 0
for (const s of stateList) for (const d of JSON.parse(readFileSync(join(out, String(s.code), 'index.json'))).districts) {
  const f = JSON.parse(readFileSync(join(out, String(s.code), `${d.code}.json`)))
  for (const [bc, list] of Object.entries(f.subDistricts)) {
    reread += list.length
    const expect = d.subDistricts.find((x) => x.code === +bc)?.villages
    if (expect !== list.length) { console.error('Count mismatch', s.code, d.code, bc); process.exit(1) }
  }
}
const bytes = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? bytes(join(dir, e.name)) : statSync(join(dir, e.name)).size), 0)
const dateMatch = basename(input).match(/(\d{1,2})([A-Za-z]{3})(\d{4})/)
const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' }
const exportDateFromFilename = dateMatch ? `${dateMatch[3]}-${MONTHS[dateMatch[2].toLowerCase()]}-${dateMatch[1].padStart(2, '0')}` : null
const meta = {
  datasetName: 'Local Government Directory (LGD) – village directory',
  authority: 'Ministry of Panchayati Raj, Government of India',
  officialSources: ['https://lgdirectory.gov.in/', 'https://panchayat.gov.in/lgd/', 'https://data.gov.in/catalog/local-government-directory-lgd'],
  attribution: 'Source: Local Government Directory (LGD), Government of India. Reformatted for Namma Aroura; not an official publication.',
  sourceFile: basename(input), sourceSha256: sha256, sourceBytes: raw.length,
  exportDateFromFilename, importedAt: new Date().toISOString(), datasetVersion: exportDateFromFilename ?? 'unknown',
  rowsRead: total, villagesImported: vCount, inhabitedVillages: inhabited, villagesWithLocalName: withLocal,
  statesAndUTs: stateList.length, districts: dCount, subDistricts: sCount,
  outputBytes: bytes(out),
  validation: { requiredColumnsPresent: true, problems, rereadVillageCount: reread, countsReconcile: reread === vCount },
  notes: [
    'Counts come only from the supplied file. Totals can differ from the live LGD portal, which changes continuously.',
    'Village names are NOT unique: use LGD codes. Same-named villages within one sub-district exist.',
    'Coordinates are not part of the LGD village export; none are included or invented.',
  ],
}
w(join(out, 'meta.json'), meta)
console.log(JSON.stringify({ ...meta, validation: meta.validation }, null, 1))
