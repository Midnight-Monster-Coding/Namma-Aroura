# India-wide village directory (LGD)

**Source of truth:** Local Government Directory (LGD), Ministry of Panchayati Raj, Government of India – https://lgdirectory.gov.in/ · https://panchayat.gov.in/lgd/ · https://data.gov.in/catalog/local-government-directory-lgd

The app never ships or queries the directory as one blob and never stores it in Firestore. A build-time importer converts the official CSV into small static JSON files; the browser downloads only what the farmer opens.

## What is currently imported
Read it from `public/data/locations/meta.json` (generated, includes the SHA-256 of the source file). For the file supplied with this upgrade (`villages.08Dec2026.csv`, export date taken from the file name):

| | |
|---|---|
| Villages imported | **677,843** (all categories; no rows dropped, no duplicate village codes) |
| States / UTs in the file | **35** |
| Districts / sub-districts | 787 / 7,102 |
| Inhabited villages | 657,972 |
| Villages with a local-language name | 176,519 (the LGD export leaves the rest blank) |
| Output size | ~30 MB of JSON (2/18.json is the largest district file at ~253 KB) |

> **Not claimed as complete.** LGD's portal reports ~677,891 villages across **36** States/UTs. The supplied file has 48 fewer rows and **no Chandigarh (LGD state code 4)**. Re-export the villages file for Chandigarh (or re-download the full "Village wise" directory) and run the importer again. The test `KNOWN GAP` in `location.test.ts` documents this and must be updated when Chandigarh is added.

## Static layout (works on Firebase Hosting or Cloudflare Pages)
```
public/data/locations/
  meta.json                       provenance, counts, validation, attribution
  states.json                     [{code,name,districts,subDistricts,villages,inhabited}]
  <stateCode>/index.json          districts -> sub-districts (+ village counts)
  <stateCode>/<districtCode>.json villages of one district, grouped by sub-district
```
A village is an array `[code, nameEn, nameLocal, status, category, census2011]` (status 0 inhabited / 1 un-inhabited / 2 forest; category 0 rural / 1 urban / 2 both / 3 unmapped).
Selecting a state downloads one small index; selecting a sub-district downloads that district's file once (cached in memory). The selector shows **inhabited villages first**; un-inhabited and forest villages are kept and one tick away. Lists are virtualised and searchable (English and local-language names).

## Identifiers
Always use LGD **codes** (`stateCode`, `districtCode`, `subDistrictCode`, `villageCode`). Village *names* are not unique: the supplied file has thousands of repeated names across districts and 11,372 repeated within a single sub-district. The UI therefore shows the LGD code and sub-district beside names, and demand pooling, matching and map grouping use codes only.
A village the farmer cannot find is stored with `villageCode: null`, `villageListed:false`, `placeReview:'pending'` and appears in the admin "needs review" queue. Such requests only pool with the same typed name inside the same sub-district.

## Updating the dataset
1. Download the village directory from the LGD site **by hand**. The portal uses a CAPTCHA; this project neither automates nor bypasses it. Use *Download Directory → Village wise* (CSV), all States.
2. `npm run import:lgd -- --input path/to/villages.DDMonYYYY.csv`
   Required columns (validated): `State Code`, `State Name(In English)`, `District Code`, `District Name (In English)`, `Sub-District Code`, `Sub-District Name (In English)`, `Village Code`, `Village Name (In English)`, `Village Name (In Local)`, `Village Category`, `Village Status`, `Census 2011 Code`.
3. Read the printed validation report (counts must reconcile, no problems). Run `npm test`.
4. Commit `public/data/locations`. Bump nothing else: `meta.json` carries the version/date.
5. If LGD changed codes (merges, renames), existing requests keep their old codes. Plan a mapping before deleting a code.

Legacy Junnar demo data was migrated with codes **verified against this file** (`src/data/legacyJunnar.ts`, re-verified by tests). "Dhamani" and "Sherapur" have no match in the Junnar sub-district and are migrated as unlisted. Optional Firestore back-fill: `scripts/migrate-firestore-places.mjs` (dry-run first; needs a service account kept outside the repo).

## Coordinates
LGD has no coordinates and none are invented. The only coordinates are 10 hand-entered, **approximate** village centres from the original demo (`DEMO_CENTRES`), labelled as such on the map. Everything else is list-only. Do not bulk-geocode through the public Nominatim endpoint; if you need coordinates, import a licensed/open dataset into a separate `coordinates` file keyed by village code.
