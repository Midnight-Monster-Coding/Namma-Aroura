import { useState } from 'react'
import { Mic, ShieldCheck } from 'lucide-react'
import type { Language } from '../../types/request'

const LANGS: { id: Language; label: string }[] = [{ id: 'mr-IN', label: 'मराठी' }, { id: 'hi-IN', label: 'हिंदी' }, { id: 'en-IN', label: 'English' }, { id: 'kn-IN', label: 'ಕನ್ನಡ' }, { id: 'bn-IN', label: 'বাংলা' }]

export function LanguageSwitch({ value, onChange, dark }: { value: Language; onChange: (l: Language) => void; dark?: boolean }) {
  return (
    <div className="chips" role="group" aria-label="Language / भाषा">
      {LANGS.map((l) => <button key={l.id} type="button" className={`chip ${dark ? '' : ''}`} aria-pressed={value === l.id} onClick={() => onChange(l.id)} lang={l.id.slice(0, 2)}>{l.label}</button>)}
    </div>
  )
}

const TEXT: Record<Language, { title: string; body: string[]; agree: string; start: string }> = {
  'mr-IN': {
    title: 'सुरू करण्यापूर्वी',
    body: [
      'हा ब्राउझरमधील कॉल-प्रोटोटाइप आहे. प्रत्यक्ष फोन कॉल होत नाही.',
      'तुमचा आवाज तुमच्या ब्राउझरकडून ओळखला जातो. ब्राउझरनुसार आवाज त्याच्या स्पीच सेवेकडे पाठवला जाऊ शकतो. Namma Aroura आवाजाचे रेकॉर्डिंग साठवत नाही.',
      'फक्त तुम्ही "हो" म्हणून पक्की केलेली विनंती (गाव, यंत्र, काम, जमीन, तारीख, तातडी, बजेट, नाव) सेवा पुरवठादारांना दिसेल.',
    ],
    agree: 'मी सहमत आहे.', start: 'कॉल सुरू करा',
  },
  'hi-IN': {
    title: 'शुरू करने से पहले',
    body: [
      'यह ब्राउज़र में चलने वाला कॉल-प्रोटोटाइप है। असली फोन कॉल नहीं होता।',
      'आपकी आवाज़ आपका ब्राउज़र पहचानता है। ब्राउज़र के अनुसार आवाज़ उसकी स्पीच सेवा तक जा सकती है। Namma Aroura आवाज़ की रिकॉर्डिंग नहीं रखता।',
      'सिर्फ़ वही अनुरोध (गाँव, मशीन, काम, ज़मीन, तारीख, ज़रूरत, बजट, नाम) सेवा प्रदाताओं को दिखेगा जिसे आप "हाँ" कहकर पक्का करेंगे।',
    ],
    agree: 'मैं सहमत हूँ।', start: 'कॉल शुरू करें',
  },
  'kn-IN': {
    title: 'ಪ್ರಾರಂಭಿಸುವ ಮೊದಲು',
    body: [
      'ಇದು ಬ್ರೌಸರ್‌ನಲ್ಲಿ ನಡೆಯುವ ಕರೆ-ಪ್ರೋಟೋಟೈಪ್. ನಿಜವಾದ ಫೋನ್ ಕರೆ ಆಗುವುದಿಲ್ಲ.',
      'ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ನಿಮ್ಮ ಬ್ರೌಸರ್ ಗುರುತಿಸುತ್ತದೆ. ಬ್ರೌಸರ್ ಅನುಸಾರ ಧ್ವನಿ ಅದರ ಸ್ಪೀಚ್ ಸೇವೆಗೆ ಹೋಗಬಹುದು. Namma Aroura ಧ್ವನಿಯನ್ನು ರೆಕಾರ್ಡ್ ಮಾಡುವುದಿಲ್ಲ.',
      'ನೀವು "ಹೌದು" ಎಂದು ದೃಢಪಡಿಸಿದ ಬೇಡಿಕೆ (ಊರು, ಯಂತ್ರ, ಕೆಲಸ, ಜಮೀನು, ದಿನಾಂಕ, ತುರ್ತು, ಬಜೆಟ್, ಹೆಸರು) ಮಾತ್ರ ಸೇವಾ ಪೂರೈಕೆದಾರರಿಗೆ ಕಾಣಿಸುತ್ತದೆ.',
    ],
    agree: 'ನಾನು ಒಪ್ಪುತ್ತೇನೆ.', start: 'ಕರೆ ಪ್ರಾರಂಭಿಸಿ',
  },
  'bn-IN': {
    title: 'শুরু করার আগে',
    body: [
      'এটি ব্রাউজারে চলা একটি কল-প্রোটোটাইপ। আসল ফোন কল হয় না।',
      'আপনার কণ্ঠস্বর আপনার ব্রাউজার চিনে নেয়। ব্রাউজার অনুযায়ী অডিও তার স্পিচ সার্ভিসে যেতে পারে। Namma Aroura অডিও রেকর্ড করে না।',
      'আপনি "হ্যাঁ" বলে নিশ্চিত করা অনুরোধটি (গ্রাম, যন্ত্র, কাজ, জমি, তারিখ, জরুরি, বাজেট, নাম) শুধু সেবাদাতারা দেখতে পাবেন।',
    ],
    agree: 'আমি সম্মত।', start: 'কল শুরু করুন',
  },
  'en-IN': {
    title: 'Before we start',
    body: [
      'This is a browser call prototype. No real telephone call takes place.',
      'Your speech is recognised by your browser. Depending on the browser, audio may be processed by its speech service. Namma Aroura does not record or store audio.',
      'Only the request you confirm (village, machinery, work, land size, date, urgency, budget, name) is saved and shown to service providers.',
    ],
    agree: 'I agree.', start: 'Start call',
  },
}

export function ConsentCard({ language, onLanguage, onStart }: { language: Language; onLanguage: (l: Language) => void; onStart: () => void }) {
  const [ok, setOk] = useState(false)
  const t = TEXT[language]
  return (
    <div className="info-panel" style={{ maxWidth: 640, margin: '0 auto' }}>
      <div className="row" style={{ marginBottom: 6 }}><ShieldCheck color="var(--leaf-dark)" /> <h2 style={{ margin: 0 }} lang={language.slice(0, 2)}>{t.title}</h2></div>
      <LanguageSwitch value={language} onChange={onLanguage} />
      <div lang={language.slice(0, 2)} style={{ marginTop: 12 }}>{t.body.map((p) => <p key={p}>{p}</p>)}</div>
      <label style={{ display: 'flex', gap: 12, alignItems: 'center', fontWeight: 600, margin: '10px 0 16px' }} lang={language.slice(0, 2)}>
        <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} style={{ width: 24, height: 24 }} /> {t.agree}
      </label>
      <button className="btn amber lg" disabled={!ok} onClick={onStart}><Mic /> <span lang={language.slice(0, 2)}>{t.start}</span></button>
    </div>
  )
}
