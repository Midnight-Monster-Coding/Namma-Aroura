# Namma Aroura – Farm Mechanization & Agri-Service Demand-Supply Aggregation

Prototype for farmers in **Junnar Taluka, Pune, Maharashtra**. Farmers request machinery by **browser voice call** (Marathi / Hindi / English / Kannada / Bengali) or a form; machinery owners see matching demand and send quotes; an FPO/admin monitors the whole network.

> **Browser Call Prototype** – the voice feature uses the browser's Web Speech API. It is **not** a telephone line. No telephony, no paid AI/speech/map APIs, no Cloud Functions.

## 1. Features
| Area | What works |
|---|---|
| Voice call (`/voice-request`) | Consent → trilingual guided Q&A (village, machinery, work, land, date, urgency, budget, name) → spoken read-back → confirm → save. Replay / mic / pause / resume / hang up / language switch, live info panel, call timer, 12 explicit call states, interim transcript, typed + tap-to-answer fallback, session kept in the tab if you hang up or refresh. |
| Manual form (`/request`) | Same fields, same validation, same `requestService` (source `manual_web`). |
| Farmer (`/farmer`, `/requests/:id`) | Own requests + status timeline, accept/decline quotes, cancel, rate completed service, nearby machinery. No sign-up (anonymous auth). |
| Community pooling | Client-side grouping by machinery + operation + village proximity (≤12 km between village centres) + date window (≤3 days) + unassigned status. Shown as *potential* only. |
| Provider (`/provider`) | Register (pending until approved), machinery CRUD + availability + date windows, ranked matching requests with reasons, quote/reject, job status flow, history + ratings. |
| Admin (`/admin`) | Metrics, 5 charts, request filters, provider approve/reject/suspend, machinery inventory, demand groups, emergency list. |
| Map (`/map`) | Leaflet + OpenStreetMap, village-centre markers, list view always shown. |

## 2. Stack
React 19 + Vite + TypeScript · React Router · Firebase (modular SDK: Auth + Firestore) · Leaflet/OSM · Recharts · Lucide · Vitest. Hosting: **Firebase Hosting**.

## 3. Structure
```
src/features/voice      SpeechParser · ConversationFlow · ConversationEngine (pure state machine) · SpeechPrompts · VoiceRequestMachine · SpeechController (adapter)
src/features/requests   requestService · requestValidation · demandGrouping · requestMatching
src/features/admin      analytics (pure functions)
src/services            config · repositories (DataStore/AuthService interfaces, demo store) · firebase (Firestore + Auth implementations)
src/hooks               useVoiceConversation · useSpeechSynthesis · useSub …
src/pages, components   UI
firestore.rules  firestore.indexes.json  firebase.json  .firebaserc
```
`Conversation engine ≠ speech provider ≠ database`: the engine only maps text → next prompt; `SpeechAdapter` (`speak/listen/stop`) is implemented for browsers today and can be replaced by a telephony adapter later.

## 4. Install & run
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 88 unit + end-to-end (demo-store) tests
npm run build      # type-check + production build into dist/
```

## 5. Demo mode (no Firebase needed)
If `VITE_FIREBASE_API_KEY` is empty (or `VITE_FORCE_DEMO=true`) the app runs on a **local store in your browser's localStorage** with clearly labelled sample data (badge "Sample", amber banner). Sample and real data are never mixed: Firebase mode never loads seed data.
Sample logins (password `demo1234`): `provider@nammaaroura.demo`, `admin@nammaaroura.demo`. "Reset demo data" is in the banner.

### Presentation script
1. `/voice-request` → tick consent → Start call → pick/say **मराठी**.
2. Say: *जुन्नर* → *ट्रॅक्टर पाहिजे* → *नांगरणी* → *दीड एकर* → *उद्या* → *तातडीची* → *माहित नाही* → *नको* → *हो*.
3. Request page shows status **Open**; `/farmer` lists it ("N farmers nearby need this machinery").
4. `/login` → sample provider → request is first in *Incoming* → enter price → **Accept & send quote**.
5. `/farmer` → **Accept quote**; provider → *My jobs* → Start work → Mark completed; farmer rates.
6. Sign out → sample admin → Overview/Requests/Demand groups reflect the new request.

## 6. Firebase setup (project `namma-aroura` is already wired in `.env.local`)
1. **Authentication → Sign-in method**: enable **Anonymous** (farmers) and **Email/Password** (providers, admin).
2. **Firestore Database → Create database** (production mode).
3. **Create the admin account**: Authentication → Users → *Add user* (email + password). Copy its **UID**.
4. Put the UID in two places: `firestore.rules` (replace `REPLACE_WITH_ADMIN_UID`) and `.env.local` (`VITE_ADMIN_UID=<uid>`). The env value only chooses which screens to show; **security is enforced by the rules**.
5. Deploy rules: `npx firebase-tools login` then `npx firebase-tools deploy --only firestore:rules,firestore:indexes`.
6. Indexes: none required (all queries are single-field/equality/`in`). `firestore.indexes.json` is intentionally empty.
7. Authentication → Settings → **Authorized domains**: make sure your Hosting domain (`namma-aroura.web.app`, `.firebaseapp.com`) is listed (default).

> ⚠️ **Deploy the rules before sharing the URL.** Web config values are identifiers, not secrets, but without rules anyone could use them.
> `namma-aroura` looks like an existing project of yours; Namma Aroura only uses the collections `users, serviceRequests, equipment, feedback, villageCenters`. The rules file **replaces** the project's current Firestore rules – merge them first if another app uses the same Firestore database.

### Environment variables
Copy `.env.example` → `.env.local` (git-ignored). Keys: `VITE_FIREBASE_*`, `VITE_ADMIN_UID`, `VITE_FORCE_DEMO`. Analytics is deliberately **not** included (farmer usage is not tracked).

## 7. Deploy to Firebase Hosting
```bash
npm run build                          # uses .env.local values at build time
npx firebase-tools login
npx firebase-tools deploy --only hosting,firestore
```
`firebase.json` serves `dist/`, rewrites all routes to `index.html` (SPA) and sets a microphone `Permissions-Policy`. HTTPS (required for microphone access) is automatic on `*.web.app`.

## 8. Security model (see `firestore.rules`)
No `allow … if true`. Farmers (anonymous) create/read only their own requests; creation is schema-validated (`status:"open"`, unassigned). Providers can register **only as `pending`**; only the admin UID can approve. Approved providers can read open requests, claim an **unassigned** request with a quote (client uses a Firestore transaction; the rule also requires `assignedProviderUid == null`, so two providers can never both win), decline, and advance only *their own* jobs `accepted → scheduled → in_progress → completed`. Farmers can accept/decline quotes and cancel. Equipment is editable only by its approved owner. Feedback: one per completed request, by that farmer. Provider contact details live in `users/{uid}` readable only by the owner and admin.

## 9. Browser speech compatibility
* **Chrome / Edge (desktop & Android)** – recommended. Recognition (`webkitSpeechRecognition`) usually sends audio to the vendor's speech service and **needs internet**. `mr-IN` recognition quality varies by browser/device; `hi-IN`/`en-IN` are more reliable.
* **Firefox** – no SpeechRecognition: the call still speaks prompts and works with buttons/typing. **Safari** – partial/variable support.
* **Kannada and Bengali** are supported in prompts, buttons and the parser. Spoken output and recognition depend on the voices and speech service of the user's browser (Chrome/Edge are best); if no `kn-IN`/`bn-IN` voice exists the question is shown as text only. Recognition quality for these languages is untested on real devices.
* The village list is still Junnar Taluka only; other regions need their own village-centre data.
* **Marathi voices** for speech output are often missing. The app waits for `voiceschanged`, uses `mr-IN` if present, otherwise a **Hindi voice** (clearly announced), otherwise shows text only.
* Microphone needs HTTPS or `localhost`. If permission is denied or recognition errors, the UI explains and keeps working via buttons/typing.
* No audio is recorded or stored; the transcript stays in the browser; only the confirmed request is saved.

## 10. Testing the voice flow
Open `/voice-request` in desktop Chrome with a microphone, run the script in §5. Also try: silence (re-prompt, then manual mode), "2" without a unit (asks acre/hectare), an unknown village (asks to confirm, keeps your wording), "नाही" at confirmation (choose what to correct), Hang up then Resume, refresh mid-call, deny the mic, switch language mid-call.
Automated: `npm test` covers the parser (95 tests incl. Marathi/Hindi/English/Kannada/Bengali/romanised phrases), engine transitions, call-state machine, grouping, matching, validation, analytics and a full scripted Marathi request → farmer → provider race → admin scenario against the demo store.

## 11. Free-tier limits (not unlimited)
Firebase **Spark**: Firestore ~50k reads / 20k writes / 20k deletes per day and 1 GiB storage; Hosting ~10 GB storage and ~360 MB/day transfer; Anonymous/Email auth is free but anonymous accounts accumulate. Real-time listeners count reads. OpenStreetMap's public tile server has a [usage policy](https://operations.osmfoundation.org/policies/tiles/) (light prototype use only – use a tile provider or self-host for production). Browser speech services are free but not guaranteed. Check current Firebase quotas before a public pilot.

## 12. Known limitations
* **Firebase mode was type-checked and boots, but live Firestore behaviour and `firestore.rules` were not exercised against a real project in the build environment** (no network access). Run through §5 once on your project and watch the browser console for `permission-denied`.
* Farmers can read only their own requests (privacy), so "N farmers nearby" for a farmer counts only pooled requests visible to them; providers and admins see the full groups.
* Map positions are **hand-entered approximate village centres**, not surveyed locations – verify before real use. Requests have no GPS.
* Demo-mode accounts/passwords live in localStorage (demo only). Demo data is per-browser.
* In Firebase mode a provider's equipment listing is shown to farmers via a denormalised `ownerApproved` flag, updated when an admin changes approval.
* "Provider reviewing" status exists in the model/labels but is not set by any action yet.
* No payments, notifications, SMS or real telephone integration. Hindi/Marathi/Kannada/Bengali phrase coverage is dictionary-based and will miss dialect variants.

## 13. Future telephone integration
Add a `TelephonySpeechAdapter implements SpeechAdapter` (incoming-call webhook → STT/TTS) and drive the same `ConversationEngine`; keep creating requests through `requestService` with `source: "phone_ivr"`. The engine, parser, validation and Firestore model need no change. Not implemented now.
