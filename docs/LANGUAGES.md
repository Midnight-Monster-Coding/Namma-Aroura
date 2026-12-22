# Languages: registry, capabilities and honest limits

Single source of truth: `src/i18n/languages/registry.ts` (`LanguageRegistry`). Nothing else keeps a language list.
Three **independent** capability systems exist for every language:

1. **Interface (UI)** – is the farmer-facing text translated? (`src/i18n/languages/<code>.ts`, one file per language, lazy-loaded)
2. **Speak to the app (speech-to-text)** – Gemini audio understanding (Firebase AI Logic) or the browser's `SpeechRecognition`.
3. **App speaks (text-to-speech)** – Gemini TTS or the browser's `speechSynthesis`.

Status values: **supported** (verified end-to-end in this app – *no language has this yet*), **experimental** (documented or plausible, not verified here, or device-dependent), **not available**.
Each capability also records its *evidence* (`official-docs`, `runtime-detection`, `assumption`, `none`).

## Capability matrix (generated from the code: `npx vite-node scripts/language-matrix.ts`)

| Language | Native name | Interface (keys translated) | Spoken questions in own language | Speak to app: Gemini | Speak to app: browser | App speaks: Gemini TTS | App speaks: browser voice |
|---|---|---|---|---|---|---|---|
| English `en-IN` | English | reviewed (200/200) | yes (hand-written) | experimental | experimental (en-IN) | experimental (en-IN) | experimental (en-IN) |
| Assamese `as-IN` | অসমীয়া | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Bengali `bn-IN` | বাংলা | machine draft (50/200) | yes (hand-written) | experimental | experimental (bn-IN) | experimental (bn-IN) | experimental (bn-IN) |
| Bodo `brx-IN` | बड़ो | English fallback | no – English text shown | experimental | not available | not available | not available |
| Dogri `doi-IN` | डोगरी | English fallback | no – English text shown | experimental | not available | not available | not available |
| Gujarati `gu-IN` | ગુજરાતી | machine draft (50/200) | no – English text shown | experimental | experimental (gu-IN) | experimental (gu-IN) | experimental (gu-IN) |
| Hindi `hi-IN` | हिन्दी | machine draft (50/200) | yes (hand-written) | experimental | experimental (hi-IN) | experimental (hi-IN) | experimental (hi-IN) |
| Kannada `kn-IN` | ಕನ್ನಡ | machine draft (50/200) | yes (hand-written) | experimental | experimental (kn-IN) | experimental (kn-IN) | experimental (kn-IN) |
| Kashmiri `ks-IN` | کٲشُر | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Konkani `kok-IN` | कोंकणी | English fallback | no – English text shown | experimental | not available | not available | not available |
| Maithili `mai-IN` | मैथिली | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Malayalam `ml-IN` | മലയാളം | machine draft (50/200) | no – English text shown | experimental | experimental (ml-IN) | experimental (ml-IN) | experimental (ml-IN) |
| Manipuri (Meitei) `mni-IN` | ꯃꯩꯇꯩꯂꯣꯟ | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Marathi `mr-IN` | मराठी | machine draft (50/200) | yes (hand-written) | experimental | experimental (mr-IN) | experimental (mr-IN) | experimental (mr-IN) |
| Nepali `ne-IN` | नेपाली | English fallback | no – English text shown | experimental | experimental (ne-NP) | experimental | experimental (ne-NP) |
| Odia `or-IN` | ଓଡ଼ିଆ | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Punjabi `pa-IN` | ਪੰਜਾਬੀ | English fallback | no – English text shown | experimental | experimental (pa-guru-IN) | experimental | experimental (pa-IN) |
| Sanskrit `sa-IN` | संस्कृतम् | English fallback | no – English text shown | experimental | not available | not available | not available |
| Santali `sat-IN` | ᱥᱟᱱᱛᱟᱲᱤ | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Sindhi `sd-IN` | سنڌي | English fallback | no – English text shown | experimental | not available | experimental | not available |
| Tamil `ta-IN` | தமிழ் | machine draft (50/200) | no – English text shown | experimental | experimental (ta-IN) | experimental (ta-IN) | experimental (ta-IN) |
| Telugu `te-IN` | తెలుగు | machine draft (50/200) | no – English text shown | experimental | experimental (te-IN) | experimental (te-IN) | experimental (te-IN) |
| Urdu `ur-IN` | اردو | English fallback | no – English text shown | experimental | experimental (ur-IN) | not available | experimental (ur-IN) |

Total interface keys: 200; critical set required for "machine draft": 50

### How to read this
* **Gemini TTS column** comes from Google's own supported-language table (Firebase AI Logic → "Generate speech", retrieved 2026-12-18) for `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`. **Bodo, Dogri, Konkani, Sanskrit and Urdu are not in that table**, and Sindhi is only in the full (non-Lite) model. A locale code is passed only where Google documents one; for the others the model auto-detects the language.
* **Gemini speech-to-text** is marked *experimental* for every language: Gemini accepts audio in any language, but nobody has measured its accuracy for each of these languages inside this app. Low-resource languages (Bodo, Dogri, Konkani, Sanskrit, Santali, Kashmiri, Manipuri, Maithili, Sindhi) are likely to be poor; the transcript is always shown for correction.
* **Browser columns** depend on the browser and device. They are checked at run time (voices list / recognition error) and never assumed.
* **Interface "machine draft (50/200)"**: only the 50 most important keys (consent, call controls, request form, place selection, errors – `src/i18n/critical.ts`) are translated; everything else shows English *for that key*. The drafts were prepared by an AI assistant and **have not been reviewed by a native speaker**. Agricultural terms (machinery, operations, units) and the privacy wording especially need review before you advertise a language as supported.
* **Spoken questions in own language**: hand-written question prompts exist for Marathi, Hindi, Kannada, Bengali and English only. For every other language the question text is English and a notice says so; the farmer can still *answer* in their own language when speech recognition works, or use buttons/typing. Nothing is silently replaced by Hindi.

## No silent substitution
* UI: untranslated languages show English (with a visible notice), never another Indian language.
* TTS: Gemini → a browser voice for **exactly** that language → otherwise the question stays on screen and the farmer is offered typing, large buttons, or an explicit choice of another spoken language. The old behaviour (Marathi read by a Hindi voice) was removed.

## Promoting a language to "supported"
Run this checklist on a real phone, then change the registry entry and cite the evidence in this file:
1. Speak 10 varied answers per field (village, machinery, operation, land, date, urgency, budget) in the language; ≥ 9/10 must be interpreted correctly or flagged for correction – never silently wrong.
2. Listen to every spoken prompt via Gemini TTS and via the device voice; check pronunciation of numbers, dates and place names.
3. A native speaker reviews the full UI dictionary and the consent text.

## Adding or improving a language
1. Add the language's keys (copy `en.ts`, translate) in `src/i18n/languages/<code>.ts`; register a loader in `src/i18n/languages/index.ts`.
2. Set `ui.status` in the registry (`machine-draft` requires all `CRITICAL_KEYS`; the test suite enforces this).
3. For spoken questions add a `Prompts` block in `src/features/voice/SpeechPrompts.ts`.
