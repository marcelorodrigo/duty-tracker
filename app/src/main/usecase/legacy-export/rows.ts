import type { OvertimeDayType, RateCategory } from '../../../contract/compensation-rate'

/**
 * The five tables as the legacy export's use cases see them, in the strings the store keeps.
 * Declared here rather than imported from the store so the use-case layer cannot reach the database
 * (the #473 dependency rules); `store.state` satisfies it structurally, and so does the value an
 * import builds.
 *
 * There is one of this shape and not five narrower ones because the document is the whole state:
 * every row of every table, in id order, with the id and the audit timestamp it was stored under.
 */
export interface LegacyProfileRow {
  readonly id: number
  /** Comma-separated, alphabetically sorted `DayOfWeek` names: the column's form. */
  readonly workingDays: string
  /** `'HH:MM:SS'`, Europe/Amsterdam wall-clock; a fraction survives an imported value. */
  readonly workStartTime: string
  readonly workEndTime: string
  readonly hourlyRate: string
  readonly standbyWeekdaySaturdayPct: string
  readonly standbySundayHolidayPct: string
  readonly calendarFeedUrl: string | null
  /** `'YYYY-MM-DDTHH:MM'`, or the export's ISO form when the row was imported with one. */
  readonly createdAt: string
}

export interface LegacyRateRow {
  readonly id: number
  readonly rateCategory: RateCategory
  readonly overtimeDayType: OvertimeDayType | null
  readonly label: string
  readonly timeFrom: string | null
  readonly timeTo: string | null
  readonly percentage: string
}

export interface LegacyPeriodRow {
  readonly id: number
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

export interface LegacyHolidayRow {
  readonly id: number
  readonly onCallPeriodId: number
  readonly date: string
  readonly name: string
}

export interface LegacyIncidentRow {
  readonly id: number
  readonly onCallPeriodId: number
  readonly name: string
  readonly startDateTime: string
  readonly endDateTime: string
  readonly createdAt: string
}

export interface LegacyStateRows {
  readonly profile: LegacyProfileRow | null
  readonly compensationRates: readonly LegacyRateRow[]
  readonly onCallPeriods: readonly LegacyPeriodRow[]
  readonly holidays: readonly LegacyHolidayRow[]
  readonly incidents: readonly LegacyIncidentRow[]
}
