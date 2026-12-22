import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { loadDictionary, translate, sanitizeLanguage, htmlLang, dirOf, type TKey } from './i18n'
import { DEFAULT_LANGUAGE, type LanguageCode } from './languages/registry'
import { hasPrompts } from '../features/voice/SpeechPrompts'

const KEY = 'namma-aroura-ui-lang'
interface Ctx { lang: LanguageCode; setLang: (l: LanguageCode) => void; t: (k: TKey, p?: Record<string, string | number>) => string; ready: boolean }
const I18nCtx = createContext<Ctx>({ lang: DEFAULT_LANGUAGE, setLang: () => {}, t: (k, p) => translate(DEFAULT_LANGUAGE, k, p), ready: true })

// a previously saved language that is no longer offered falls back to English
const readStored = (): LanguageCode => { try { const l = sanitizeLanguage(localStorage.getItem(KEY)); return hasPrompts(l) ? l : DEFAULT_LANGUAGE } catch { return DEFAULT_LANGUAGE } }

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: LanguageCode }) {
  const [lang, setLangState] = useState<LanguageCode>(initial ?? readStored())
  const [ready, setReady] = useState(false)
  const [, bump] = useState(0)

  useEffect(() => {
    let live = true
    setReady(false)
    loadDictionary(lang).catch(() => ({})).then(() => { if (live) { setReady(true); bump((n) => n + 1) } })
    document.documentElement.lang = htmlLang(lang)
    document.documentElement.dir = dirOf(lang)
    return () => { live = false }
  }, [lang])

  const setLang = useCallback((l: LanguageCode) => { setLangState(l); try { localStorage.setItem(KEY, l) } catch { /* storage unavailable */ } }, [])
  const t = useCallback((k: TKey, p?: Record<string, string | number>) => translate(lang, k, p), [lang, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  const value = useMemo(() => ({ lang, setLang, t, ready }), [lang, setLang, t, ready])
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>
}
export const useI18n = () => useContext(I18nCtx)
