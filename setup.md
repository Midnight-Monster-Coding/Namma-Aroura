# Namma Aroura – setup guide

Everything in the code is finished and tested in demo mode. The steps below need your Firebase / Google login, so only you can do them. Allow ~40 minutes.
Firebase project: **namma-aroura** (`.firebaserc`). **Stay on the Spark (free) plan. Do not add a billing account.**

## A. Manual steps (in this order)

### 1. Tools
Node.js (Firebase 13 wants ≥ 24.12; older versions only print warnings), then `npm ci`.

### 2. Try demo mode (2 minutes, optional)
`.env.local` → `VITE_FORCE_DEMO=true`, `npm run dev`. Logins (sample data): `provider@nammaaroura.demo` / `admin@nammaaroura.demo`, password `demo1234`. Set it back to `false` for real use. AI is off in demo mode.

### 3. Firebase console
1. **Authentication → Sign-in method**: enable **Anonymous** (farmers) and **Email/Password** (providers, admin).
2. **Firestore Database → Create database** (production mode, e.g. `asia-south1`).
3. **Authentication → Settings → Authorized domains**: `namma-aroura.web.app`, `namma-aroura.firebaseapp.com`, and `localhost` for development. (Gemini calls from a domain that is not authorised/registered fail.)
4. **Create the admin user**: Authentication → Users → Add user; copy its **UID**.

### 4. Admin UID (required before deploying rules)
```bash
npm run rules:set-admin -- <ADMIN_UID>      # writes the UID into firestore.rules
```
and put the same UID in `.env.local` as `VITE_ADMIN_UID=<ADMIN_UID>` (UI hint only). `firebase deploy` runs `scripts/check-rules.mjs` first and **refuses to deploy** while `REPLACE_WITH_ADMIN_UID` is still in the file. *(In the files you sent, `VITE_ADMIN_UID` was empty and the placeholder was still in the rules, so the admin account would not have worked.)*

### 5. Gemini via Firebase AI Logic (free tier)
1. Firebase console → **AI Logic → Get started → Gemini Developer API**. Choose the Gemini Developer API provider (not Vertex AI, which needs billing). Let the console enable the required APIs on the Spark plan. Your screenshot shows the web app *Namma Aroura* is already registered with App Check **Enforced** – keep it enforced.
2. **App Check**: Firebase console → App Check → your web app → register **reCAPTCHA Enterprise** (or v3). Put the site key in `.env.local` as `VITE_APPCHECK_SITE_KEY` (and `VITE_APPCHECK_PROVIDER=v3` if you chose v3). For local development, create a **debug token** in the App Check console and set `VITE_APPCHECK_DEBUG_TOKEN` (never commit a real one).
3. Do **not** put any Gemini API key in the app or `.env.local`. Firebase AI Logic keeps the key server-side. *(The API key visible in your screenshot is now exposed to anyone who saw it: delete or rotate it in Google AI Studio / Cloud Console → Credentials and restrict any key you keep.)*
4. Models are defaults in `src/features/ai/aiConfig.ts` (`gemini-3.8-flash`, `gemini-3.8-flash-lite-tts`, `gemini-3.8-flash-tts`); override with `VITE_GEMINI_*`. Check Google's current pricing/free-tier pages before changing them, and watch **Firebase console → AI Logic → AI monitoring** for usage. Set `VITE_AI_ENABLED=false` to disable AI entirely.
5. Without a site key, AI calls are refused by the server (App Check is enforced) and the app falls back to buttons/typing/browser speech – by design.

### 6. Deploy
```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,firestore:indexes   # guard runs first
npm run build
npx firebase-tools deploy --only hosting
```
**Deploy rules before sharing the link.** These rules replace any existing rules of this Firebase project: check that nothing else in `namma-aroura` uses Firestore. The old `villageCenters` collection is no longer used.

### 7. First checks on a real phone (Chrome)
Choose a language → voice call → consent → pick State/District/Sub-district → answer by tapping the microphone → check the village candidates → confirm → submit. Try: deny the microphone, switch off wifi, answer unclearly. Register a provider with several service areas, approve it as admin, send a quote, accept it as the farmer. Open the Admin page and clear the "village not listed" queue.

### 8. Run the rules tests (recommended before real use)
`cd rules-tests && npm install && npm test` (needs JDK 25+ and internet for the emulator download).

### 9. Optional data migration
Old Firestore documents work without changes (migrated on read). To store LGD codes in the old documents too: `scripts/migrate-firestore-places.mjs --dry-run`, then `--apply` (needs `firebase-admin` and a service-account file kept **outside** the repository).

## B. What I still need from you / what needs people
1. **Chandigarh** (LGD code 4) is missing from your LGD export. Re-export and run `npm run import:lgd -- --input <file.csv>` (see docs/LOCATION_DATA.md).
2. **Native-speaker review** of every translated language (Marathi, Hindi, Kannada, Bengali, Gujarati, Tamil, Telugu, Malayalam), especially the consent/privacy text and machinery/operation terms; native translations for the 14 languages that currently show English (incl. Punjabi and Odia, which have no dictionary at all).
3. **Real-device voice tests** per language (checklist in docs/LANGUAGES.md); only then should any language be marked "supported".
4. **A coordinates dataset** if you want village-level map points beyond the 10 demo centres.
5. A decision on **map tiles** for production (docs/MAPS.md).

## C. Known limits
Live Firebase, App Check, Gemini and real microphones could not be exercised in the build sandbox (no credentials, no audio hardware, no internet to Google). See README "Verification status".
