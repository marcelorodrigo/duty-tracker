/**
 * The payloads the period operations accept, one per channel in `contract/operations.ts`. The
 * boundary already parsed and checked their formats, so these are the payload shapes and nothing
 * more: every value is the store's text (`'YYYY-MM-DDTHH:MM'`), never a Date.
 */

export interface PeriodId {
  readonly id: number
}

export interface NewOnCallPeriod {
  readonly startDateTime: string
  readonly endDateTime: string
}

export interface OnCallPeriodUpdate {
  readonly id: number
  readonly startDateTime: string
  readonly endDateTime: string
}
