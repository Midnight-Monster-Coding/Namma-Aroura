/** Call-state machine: which UI/call states exist and which transitions are legal. */
export type CallState =
  | 'idle' | 'consent' | 'speaking' | 'listening' | 'processing' | 'clarifying'
  | 'paused' | 'confirming' | 'submitting' | 'completed' | 'error' | 'ended'

export type CallEvent =
  | 'OPEN_CONSENT' | 'ACCEPT' | 'DECLINE' | 'SPEAK' | 'LISTEN' | 'HEARD' | 'CLARIFY' | 'CONFIRM'
  | 'SUBMIT' | 'SUCCESS' | 'FAIL' | 'PAUSE' | 'RESUME' | 'HANGUP' | 'ERROR' | 'RESET'

const T: Record<CallState, Partial<Record<CallEvent, CallState>>> = {
  idle: { OPEN_CONSENT: 'consent', SPEAK: 'speaking', RESET: 'idle' },
  consent: { ACCEPT: 'speaking', DECLINE: 'idle', RESET: 'idle' },
  speaking: { HEARD: 'processing', LISTEN: 'listening', CLARIFY: 'clarifying', CONFIRM: 'confirming', SPEAK: 'speaking', PAUSE: 'paused', HANGUP: 'ended', ERROR: 'error', SUCCESS: 'completed' },
  listening: { HEARD: 'processing', SPEAK: 'speaking', CLARIFY: 'clarifying', CONFIRM: 'confirming', PAUSE: 'paused', HANGUP: 'ended', ERROR: 'error' },
  processing: { SPEAK: 'speaking', CLARIFY: 'clarifying', CONFIRM: 'confirming', LISTEN: 'listening', SUBMIT: 'submitting', PAUSE: 'paused', HANGUP: 'ended', ERROR: 'error' },
  clarifying: { LISTEN: 'listening', SPEAK: 'speaking', HEARD: 'processing', PAUSE: 'paused', HANGUP: 'ended', ERROR: 'error', CONFIRM: 'confirming' },
  paused: { RESUME: 'speaking', HANGUP: 'ended', SPEAK: 'speaking' },
  confirming: { LISTEN: 'listening', SPEAK: 'speaking', HEARD: 'processing', SUBMIT: 'submitting', PAUSE: 'paused', HANGUP: 'ended', ERROR: 'error', CLARIFY: 'clarifying' },
  submitting: { SUCCESS: 'completed', FAIL: 'confirming', ERROR: 'error', HANGUP: 'submitting' },
  completed: { RESET: 'idle', HANGUP: 'completed' },
  error: { HEARD: 'processing', SPEAK: 'speaking', LISTEN: 'listening', CLARIFY: 'clarifying', RESET: 'idle', HANGUP: 'ended', RESUME: 'speaking', CONFIRM: 'confirming' },
  ended: { RESET: 'idle', OPEN_CONSENT: 'consent' },
}

/** Returns the next state, or the current one if the transition is not allowed. */
export function transition(state: CallState, event: CallEvent): CallState {
  return T[state][event] ?? state
}
export const canTransition = (state: CallState, event: CallEvent) => !!T[state][event]

/** states in which the call (and its timer) is live */
export const ACTIVE_STATES: CallState[] = ['speaking', 'listening', 'processing', 'clarifying', 'paused', 'confirming', 'submitting', 'error']
export const isCallActive = (s: CallState) => ACTIVE_STATES.includes(s)

export const STATE_LABEL: Record<CallState, string> = {
  idle: 'Ready', consent: 'Waiting for consent', speaking: 'Namma Aroura is speaking', listening: 'Listening…',
  processing: 'Understanding your answer', clarifying: 'Please answer again', paused: 'Paused',
  confirming: 'Please confirm', submitting: 'Saving your request…', completed: 'Request submitted',
  error: 'Problem – use buttons or typing', ended: 'Call ended',
}
