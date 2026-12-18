# Namma Aroura – setup guide

Everything in the code is finished and tested in demo mode. The steps below are the things only you can do, because they need your Firebase / Google login. Total time: about 20–30 minutes.

Firebase project: **namma-aroura** (already wired into `.env.local` and `.firebaserc`).

---

## A. What you must do manually

### 1. Install tools (once)
- Install Node.js 20 or newer.
- In the project folder run: `npm install`

### 2. Check the app locally in demo mode (optional, 2 minutes)
- In `.env.local` set `VITE_FORCE_DEMO=true`, run `npm run dev`, open the URL shown.
- Demo logins (sample data only): `provider@nammaaroura.demo` / `demo1234`, `admin@nammaaroura.demo` / `demo1234`.
- Set it back to `false` for real use.

### 3. Firebase console (https://console.firebase.google.com → project namma-aroura)
1. **Build → Authentication → Get started → Sign-in method**
   - Enable **Anonymous** (farmers use it, no sign-up).
   - Enable **Email/Password** (providers and admin).
2. **Build → Firestore Database → Create database**
   - Choose production mode and a region close to you (for example `asia-south1` Mumbai).
   - The Spark (free) plan is enough.
3. **Authentication → Settings → Authorized domains**
   - Make sure `namma-aroura.web.app` and `namma-aroura.firebaseapp.com` are listed (they normally are). Add `localhost` if missing.
4. **Create the admin account**
   - Authentication → Users → **Add user** → your own email and a strong password.
   - Copy that user's **User UID**.

### 4. Put the admin UID in two places
- `firestore.rules`: replace `REPLACE_WITH_ADMIN_UID` with the UID.
- `.env.local`: set `VITE_ADMIN_UID=<the same UID>`.

### 5. Deploy rules, then the site
```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,firestore:indexes
npm run build
npx firebase-tools deploy --only hosting
```
Your site will be at `https://namma-aroura.web.app`.

**Important:** deploy the rules *before* sharing the link. If `namma-aroura` already has another app's Firestore data, these rules **replace** the existing rules. Check first.

### 6. First-run checks (real device)
- Open the site in **Chrome or Edge** on a phone, go to *Voice request*, allow the microphone, and try each language.
- Register a provider account, then sign in as admin and **approve** it (providers stay pending until approved).
- Place a test request, quote it as the provider, accept as the farmer.

### 7. Recommended hardening (optional)
- Google Cloud Console → APIs & Services → Credentials → your browser API key → restrict by **HTTP referrer** to `namma-aroura.web.app/*`, `namma-aroura.firebaseapp.com/*`, `localhost/*`.
- Do not commit `.env.local` (it is git-ignored). The zip I send contains it, so do not share the zip publicly.

---

## B. What I still need from you

1. **Villages for Karnataka and West Bengal.** The built-in list covers only 12 Junnar villages (with Marathi, Hindi, Kannada and Bengali names). Send the villages/talukas you want (names and, if possible, latitude/longitude), and I will add them so matching and the map work there.
2. **Native-speaker review of Kannada and Bengali.** Prompts, button labels and keyword lists were written by me, not checked by a native speaker. Please have a farmer or translator try one full call in each language and send me wrong or unnatural phrases.
3. **Real-device voice results.** Tell me which phone/browser could or could not speak and recognise Kannada and Bengali; I can adjust fallbacks.
4. **Analytics.** I left Firebase Analytics out (it is not needed and adds tracking). Tell me if you want it.
5. **Provider approval policy** (who approves, any documents needed), if you want more than the current manual admin approval.

---

## C. Known limits
- Live Firebase, real microphone recognition and Kannada/Bengali font rendering could not be tested in my environment; only demo mode and unit/end-to-end tests ran.
- Voice recognition and speech output rely on the browser; audio may go to the browser's speech service. The app never records or stores audio.
- No payments, SMS or real phone calls.
