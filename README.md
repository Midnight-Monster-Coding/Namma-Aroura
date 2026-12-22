# Namma Aroura – Farm Mechanization & Agri-Service Demand-Supply Network

Farmers anywhere in **India** request machinery by **browser voice call** (22 scheduled languages + English in the language registry; see the honest capability matrix in [docs/LANGUAGES.md](docs/LANGUAGES.md)) or a form. Machinery owners see matching demand and send quotes; an FPO/admin monitors the network. The original Junnar Taluka sample data is kept for the demo.

> **Browser Call Prototype.** Voice runs in the browser (microphone recording + Gemini AI via Firebase AI Logic, or the browser's own speech service). It is **not** a telephone line. No telephony, no paid APIs, no Cloud Functions, no automatic billing.

## 1. What changed in this upgrade
| Area | Now |
|---|---|
| Languages | Central `LanguageRegistry` (23 entries). UI, speech-to-text and text-to-speech are three independent capability statuses (supported / experimental / not available) with the evidence for each. Per-language lazy-loaded dictionaries. |
| Gemini | Firebase AI Logic (Gemini Developer API) behind adapters: audio → structured interpretation (Zod-validated), text-to-speech with caching. App Check required. Models set in one config file. Free-tier only; quota/timeout/network errors fall back to buttons/typing. |
| Voice | Tap to record, tap to stop (no streaming), cancel, replay, edit what was heard, typed answers, large buttons. The deterministic conversation engine still decides everything; Gemini only suggests a normalised value. |
| Privacy | Explicit consent screen before any audio goes to Gemini; names are typed-only and never sent; no audio is stored; no UID/phone/profile is sent. |
| Locations | All 677,843 villages of the supplied LGD export, State → District → Sub-district → Village, lazy-loaded static JSON, virtualised search, "village not listed" → admin review. LGD codes everywhere. |
| Data model | `place` (LGD codes + names) on requests, equipment and providers; `serviceAreas` (district / sub-district / village); legacy documents migrated on read. |
| Map | Location-aware, clustering instead of offsets, approximate vs exact points distinguished, list view always shown. |
| Security | Rules validate LGD places and all language ids; pre-deploy guard refuses a placeholder admin UID. |

## 2. Stack
React 19 + Vite + TypeScript · React Router · Firebase (Auth + Firestore + AI Logic + App Check) · Zod · Leaflet/OSM (+markercluster) · Recharts · Lucide · Vitest.

## 3. Architecture
```
src/i18n/                     registry.ts (LanguageRegistry) · en.ts (source keys) · <code>.ts (one per language) · critical.ts · I18nProvider
src/features/location/        LGD types · locationService (lazy fetch + cache) · search/matching · place helpers · migration
src/features/ai/              aiConfig (models, limits) · geminiClient (Firebase AI Logic) · interpreter (STT port) · tts (output port) · audioRecorder · schemas (Zod) · aiErrors
src/features/voice/           ConversationEngine (pure state machine) · ConversationFlow · SpeechParser · SpeechPrompts · SpeechController (browser adapter)
src/features/requests/        requestService · validation · demand grouping · matching (all LGD-code based)
src/components/location/      PlacePicker · ServiceAreaPicker · SearchList (virtualised)
scripts/                      import-lgd.mjs · set-admin-uid.mjs · check-rules.mjs · migrate-firestore-places.mjs · language-matrix.ts
public/data/locations/        generated LGD JSON (see docs/LOCATION_DATA.md)
```
`Conversation engine ≠ speech provider ≠ database`. The engine maps text → next prompt. Speech input is a `SpeechInterpreter` port (Gemini today), output is `SpeechOutput` (Gemini → exact browser voice → text). A future telephony provider implements the same ports; the engine does not change.

**What Gemini may and may not do.** It returns `{transcript, detectedLanguage, field, normalizedValue, confidence, alternatives, needsClarification}`. That JSON is parsed, Zod-validated, must be for the field asked, and the value must be in the field's canonical vocabulary; then the *same deterministic parsers* as for typed text accept or refuse it. Village names are matched only against the official sub-district list; several matches are shown to the farmer (with sub-district and LGD code). Gemini never writes Firestore, approves, prices, groups or decides access. Every request is read back and confirmed before it is saved; "submitted" appears only after the store confirms.

## 4. Install, test, build
```bash
npm ci
npm run dev          # http://localhost:5173
npm run test         # 195 tests (unit, LGD dataset, AI layer with mocked models, demo-store workflows, static rules checks)
npm run build        # tsc --noEmit + vite build
```
Firebase 13 needs Node ≥ 24.12 (npm prints EBADENGINE warnings on older Node; the project was built and tested on Node 22 in the upgrade sandbox).
Firestore rules behaviour tests (emulator) live in `rules-tests/` and need JDK 25+ and network access: `cd rules-tests && npm install && npm test`. **They have not been run yet** (see "Verification status").

## 5. Demo mode (no Firebase needed)
No `VITE_FIREBASE_API_KEY` (or `VITE_FORCE_DEMO=true`) → local store in the browser with labelled sample data (Junnar plus three real LGD villages in Karnataka, Telangana and Tamil Nadu, and one unlisted village for the review queue). AI is off in demo mode; buttons, typing and browser speech work. Sample logins (`demo1234`): `provider@nammaaroura.demo`, `admin@nammaaroura.demo`. Older browser data is migrated automatically.

## 6. Firebase, Gemini and App Check
See [setup.md](setup.md) for click-by-click steps. In short: Anonymous + Email auth, Firestore, **Firebase AI Logic with the Gemini Developer API provider**, **App Check (reCAPTCHA Enterprise or v3) registered and its site key in `VITE_APPCHECK_SITE_KEY`**, authorised domains, admin UID in the rules, deploy rules, then hosting. Do **not** create or paste a Gemini API key into the app.

Free-tier reality: Firebase Spark and the Gemini free tier have request/token quotas and rate limits that Google may change; they are **not unlimited**. When a limit is hit the call screen says so (in the selected language where translated) and continues with buttons/typing; further AI calls pause for 60 s. Never switch the project to Blaze or attach billing for this prototype. Google may use content sent through the free tier to improve its products – hence the consent text and the rule that names/phone numbers are never sent.

## 7. Firestore schema changes
* `serviceRequests`: + `place{stateCode,stateName,districtCode,districtName,subDistrictCode,subDistrictName,villageCode|null,villageName,villageNameLocal?,villageListed}`, + `placeReview: null|'pending'|'resolved'|'dismissed'`; `language` accepts all registry ids; `village`/`villageMatched` kept (derived from `place`). Status `reviewing` retired (nothing ever set it); old documents are read as `open`.
* `equipment`: + `place`, + `serviceAreas[{level:'district'|'subDistrict'|'village', …codes…}]`; `village`/`serviceVillages` kept in sync for old readers.
* `users` (providers): + `place`, + `serviceAreas`.
* `villageCenters` collection removed (directory is static files).
* Migration: automatic on read in the app; optional back-fill script `scripts/migrate-firestore-places.mjs`. Existing records are never deleted.

## 8. Security model
No open rules; farmers read only their own requests; providers must be approved; users cannot approve themselves; only the admin reviews unlisted villages. The admin UID must be set: `npm run rules:set-admin -- <UID>`; `firebase deploy` runs `scripts/check-rules.mjs` first and aborts while the placeholder is present. `.env.*`, service-account keys and `*.pem` are git-ignored. The Firebase web config is an identifier, not a secret; protection comes from rules + App Check.
Rules cannot read the static dataset or loop over arrays, so they validate the *shape* of `place`; the app verifies code chains against the dataset (`verifyChain`) and service-area element contents.

## 9. Browser compatibility
Needs HTTPS (or localhost) for the microphone. Recording uses `MediaRecorder`, picking webm/opus, mp4 or ogg (all accepted by Gemini); only desktop Chromium was exercised during the upgrade, so Safari/Firefox/Android recording is untested. Browser `SpeechRecognition` exists in Chrome/Edge (and partially Safari) only, and usually sends audio to the vendor. Voices for `speechSynthesis` vary per device; many Indian-language voices are missing, in which case the Gemini voice (if consented/available) or on-screen text is used. Ol Chiki, Meitei Mayek and some Indic fonts may not render on old devices.

## 10. Verification status (what was actually run)
See "Final report" in the hand-over message; short version: `npm ci`, `npm run test` (195 pass), `npm run build` pass on a clean copy; 28 browser checks (Chromium via Playwright, demo mode) pass. **Not run:** Firestore-emulator rules tests; any live Gemini/App Check/Firebase call; real-device microphone/voice; native-speaker review.

## 11. Known limitations
* Chandigarh (LGD code 4) is missing from the supplied export; the dataset is a snapshot (2026-12-08).
* Interface translations are machine drafts covering the 50 critical keys in 8 languages; 14 languages show English. Machinery/operation names are translated only for the original 5 languages.
* Provider, admin and dashboard screens, request-tracking labels and status badges are still English; only the farmer's home, consent, call, request form and location picker are localised.
* Spoken questions exist in 5 languages; elsewhere English text is shown with a notice.
* Gemini speech recognition accuracy per language is unmeasured. The "guntha" and other local land units are not converted (the model is told to ask).
* Only 10 villages have (approximate, hand-entered) coordinates.
* Public OSM tiles are not for production traffic (docs/MAPS.md).
* No payments, notifications, SMS or real telephone integration.
