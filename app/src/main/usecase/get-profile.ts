import type { EngineerProfile } from '../../contract/profile'
import { ProfileNotFoundError } from '../domain/errors'

/**
 * The row this use case reads, in the strings the store keeps. Declared here rather than imported
 * from the store so the use case cannot reach the database (the #473 dependency rules);
 * `store.profile` satisfies it structurally, and #489 replaces it with the profile's domain type.
 */
export interface ProfileRow {
  readonly id: number
  /** Comma-separated `DayOfWeek` names, sorted, as `records.ts` documents the column. */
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
      throw new ProfileNotFoundError('There is no engineer profile yet.')
    }

    return {
      id: row.id,
      // The column is a sorted CSV of day names; the operation's output schema is what rejects a
      // name that is not a day.
      workingDays: row.workingDays.split(',') as EngineerProfile['workingDays'],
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
