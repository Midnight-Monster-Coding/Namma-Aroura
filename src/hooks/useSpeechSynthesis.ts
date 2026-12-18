import { useEffect, useState } from 'react'
import type { BrowserSpeechAdapter, VoiceAvailability } from '../features/voice/SpeechController'
import { isSynthesisSupported } from '../features/voice/SpeechController'
import type { Language } from '../types/request'

/** Loads voices (async `voiceschanged`) and reports whether a suitable voice exists for the language. */
export function useSpeechSynthesis(adapter: BrowserSpeechAdapter, language: Language) {
  const [ready, setReady] = useState(false)
  const [availability, setAvailability] = useState<VoiceAvailability>({ exact: false, fallbackLang: null, voiceName: null })
  useEffect(() => {
    let alive = true
    adapter.loadVoices().then(() => { if (alive) { setReady(true); setAvailability(adapter.availability(language)) } })
    return () => { alive = false }
  }, [adapter, language])
  useEffect(() => { if (ready) setAvailability(adapter.availability(language)) }, [adapter, language, ready])
  return { supported: isSynthesisSupported(), ready, availability }
}
