import type { Database } from '../database'
import type { EngineerProfileRecord, EngineerProfileValues } from '../records'

export interface EngineerProfileRepository {
  /** The app has one engineer, so there is one row. `undefined` only before the seed has run. */
  find(): EngineerProfileRecord | undefined

  /** Rewrites the row's editable columns. Returns false when there was no profile to update. */
  update(id: number, values: EngineerProfileValues): boolean
}

const COLUMNS = `id,
  working_days                 AS workingDays,
  work_start_time              AS workStartTime,
  work_end_time                AS workEndTime,
  hourly_rate                  AS hourlyRate,
  standby_weekday_saturday_pct AS standbyWeekdaySaturdayPct,
  standby_sunday_holiday_pct   AS standbySundayHolidayPct,
  calendar_feed_url            AS calendarFeedUrl,
  created_at                   AS createdAt`

export function createEngineerProfileRepository(database: Database): EngineerProfileRepository {
  return {
    find: () =>
      database.get<EngineerProfileRecord>(
        `SELECT ${COLUMNS} FROM engineer_profile ORDER BY id LIMIT 1`
      ),

    update(id, values) {
      const { changes } = database.run(
        `UPDATE engineer_profile
            SET working_days = ?,
                work_start_time = ?,
                work_end_time = ?,
                hourly_rate = ?,
                standby_weekday_saturday_pct = ?,
                standby_sunday_holiday_pct = ?,
                calendar_feed_url = ?
          WHERE id = ?`,
        values.workingDays,
        values.workStartTime,
        values.workEndTime,
        values.hourlyRate,
        values.standbyWeekdaySaturdayPct,
        values.standbySundayHolidayPct,
        values.calendarFeedUrl,
        id
      )

      return changes > 0
    }
  }
}
