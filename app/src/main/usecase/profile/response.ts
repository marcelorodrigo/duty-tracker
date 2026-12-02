import type { EngineerProfile } from '../../../contract/profile'
import type { ProfileValues } from '../../domain/engineer-profile'
import { calendarOrder, parseWorkingDays, storeWorkingDays } from '../../domain/working-days'

/**
 * The row the profile use cases read, in the strings the store keeps. Declared here rather than
 * imported from the store so the use-case layer cannot reach the database (the #473 dependency
 * rules); `store.profile` satisfies it structurally.
 */
export interface ProfileRow {
  readonly id: number
  /** Comma-separated `DayOfWeek` names in alphabetical order, as the Java converter stored them. */
  readonly workingDays: string
  readonly workStartTime: string
  readonly workEndTime: string
  readonly hourlyRate: string
  readonly standbyWeekdaySaturdayPct: string
  readonly standbySundayHolidayPct: string
  readonly calendarFeedUrl: string | null
}

/** The store columns a create or update writes, in the names `records.ts` gives them. */
export interface ProfileColumns {
  readonly workingDays: string
  readonly workStartTime: string
  readonly workEndTime: string
  readonly hourlyRate: string
  readonly standbyWeekdaySaturdayPct: string
  readonly standbySundayHolidayPct: string
  readonly calendarFeedUrl: string | null
}

/** The row's editable values, which is what an update falls back to for the values it omits. */
export function toProfileValues(row: ProfileRow): ProfileValues {
  return {
    workingDays: parseWorkingDays(row.workingDays),
    workStartTime: row.workStartTime,
    workEndTime: row.workEndTime,
    hourlyRate: row.hourlyRate,
    standbyWeekdaySaturdayPercentage: row.standbyWeekdaySaturdayPct,
    standbyWeekdaySundayHolidayPercentage: row.standbySundayHolidayPct,
    calendarFeedUrl: row.calendarFeedUrl
  }
}

/** `ProfileValues` in the store's column names, with the days written the way Java wrote them. */
export function toProfileColumns(values: ProfileValues): ProfileColumns {
  return {
    workingDays: storeWorkingDays(values.workingDays),
    workStartTime: values.workStartTime,
    workEndTime: values.workEndTime,
    hourlyRate: values.hourlyRate,
    standbyWeekdaySaturdayPct: values.standbyWeekdaySaturdayPercentage,
    standbySundayHolidayPct: values.standbyWeekdaySundayHolidayPercentage,
    calendarFeedUrl: values.calendarFeedUrl
  }
}

/**
 * `EngineerProfileResponse`, field for field. The days leave the alphabetical column as the calendar
 * order Java answered in, and the decimals leave at the scale the columns keep.
 */
export function toProfileResponse(row: ProfileRow): EngineerProfile {
  return {
    id: row.id,
    workingDays: calendarOrder(parseWorkingDays(row.workingDays)),
    workStartTime: row.workStartTime,
    workEndTime: row.workEndTime,
    hourlyRate: row.hourlyRate,
    standbyWeekdaySaturdayPercentage: row.standbyWeekdaySaturdayPct,
    standbyWeekdaySundayHolidayPercentage: row.standbySundayHolidayPct,
    calendarFeedUrl: row.calendarFeedUrl
  }
}
