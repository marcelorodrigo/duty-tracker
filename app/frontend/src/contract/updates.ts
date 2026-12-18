import type {
  UpdateSettings as GeneratedUpdateSettings,
  UpdateStatus as GeneratedUpdateStatus
} from '../../bindings/github.com/marcelorodrigo/duty-tracker/app/internal/contract/index.js'

/** The updater snapshot the shell reads and receives on the typed `app:update` event. */
export type UpdateStatus = GeneratedUpdateStatus

/** The automatic-updates switch the Settings pane writes. */
export type UpdateSettings = GeneratedUpdateSettings

export const UPDATE_STATES = [
  'idle',
  'checking',
  'downloading',
  'verifying',
  'installing',
  'ready',
  'up-to-date',
  'error'
] as const

export type UpdateState = (typeof UPDATE_STATES)[number]

export function isUpdateState(value: string | undefined): value is UpdateState {
  return value !== undefined && (UPDATE_STATES as readonly string[]).includes(value)
}

/** One-shot notices carried on an emitted status: they ask the shell for a toast. */
export const UPDATE_NOTICE_UP_TO_DATE = 'up-to-date'
export const UPDATE_NOTICE_ERROR = 'error'
