import type { EngineerProfile } from '../../contract/profile'
import { AppError } from '../../contract/result'

/**
 * The row this use case reads, in the strings the store keeps. Declared here rather than imported
 * from the store so the use case cannot reach the database (the #473 dependency rules);
 * `store.profile` satisfies it structurally.
 */
export interface ProfileRow {
  readonly id: number
  /** Comma-separated `DayOfWeek` names, in whatever order the column was last written. */
  readonly workingDays: string
  readonly workStartTime: string
  readonly workEndTime: string
  readonly hourlyRate: string
  readonly standbyWeekdaySaturdayPct: string
  readonly standbySundayHolidayPct: string
  readonly calendarFeedUrl: string | null
  readonly createdAt: string
}

export interface ProfileReader {
  find(): ProfileRow | undefined
}

/** `profile:get` (#487). Create, update and delete follow with #489. */
export function createGetProfile(read: ProfileReader): () => EngineerProfile {
  return () => {
    const row = read.find()

    if (row === undefined) {
      throw new AppError('PROFILE_MISSING', 'There is no engineer profile yet.')
    }

    return {
      id: row.id,
      workingDays: sortedDayNames(row.workingDays),
      workStartTime: row.workStartTime,
      workEndTime: row.workEndTime,
      hourlyRate: row.hourlyRate,
      standbyWeekdaySaturdayPercentage: row.standbyWeekdaySaturdayPct,
      standbyWeekdaySundayHolidayPercentage: row.standbySundayHolidayPct,
      calendarFeedUrl: row.calendarFeedUrl,
      createdAt: row.createdAt
    }
  }
}

/**
 * The column is a comma-separated set, so its order is whatever wrote it last; the response
 * carries the set as a sorted array, the shape the Java API emitted. The cast is the one place a
 * stored string becomes a day name, and the operation's output schema is what rejects a name that
 * is not a day.
 */
function sortedDayNames(stored: string): EngineerProfile['workingDays'] {
  return stored.split(',').sort() as EngineerProfile['workingDays']
}
