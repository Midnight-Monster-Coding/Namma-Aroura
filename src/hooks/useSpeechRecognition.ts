import { isRecognitionSupported } from '../features/voice/SpeechController'

/** Feature detection for SpeechRecognition (Chrome/Edge/Safari prefix aware). */
export function useSpeechRecognitionSupport() {
  return { supported: isRecognitionSupported() }
}
