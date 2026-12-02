import type { Database } from '../database'
import type { HolidayRecord, HolidayValues } from '../records'

export interface HolidayRepository {
  findByPeriodId(periodId: number): HolidayRecord[]

  /** Adds one holiday and returns it as stored. A duplicate date for the period is rejected. */
  create(values: HolidayValues): HolidayRecord

  /**
   * Replaces the whole set for one period in a single transaction: the screen edits the list, not
   * the rows, so a failure halfway through must leave the previous set in place.
   */
  replaceForPeriod(periodId: number, holidays: readonly Omit<HolidayValues, 'onCallPeriodId'>[]): HolidayRecord[]
}

const COLUMNS = `id,
  on_call_period_id AS onCallPeriodId,
  name,
  date`

export function createHolidayRepository(database: Database): HolidayRepository {
  const repository: HolidayRepository = {
    findByPeriodId: (periodId) =>
      database.all<HolidayRecord>(
        `SELECT ${COLUMNS} FROM holiday WHERE on_call_period_id = ? ORDER BY date`,
        periodId
      ),

    create(values) {
      const { lastInsertRowid } = database.run(
        'INSERT INTO holiday (on_call_period_id, name, date) VALUES (?, ?, ?)',
        values.onCallPeriodId,
        values.name,
        values.date
      )

      const created = database.get<HolidayRecord>(
        `SELECT ${COLUMNS} FROM holiday WHERE id = ?`,
        lastInsertRowid
      )

      if (created === undefined) {
        throw new Error(`holiday ${lastInsertRowid} is missing right after it was inserted`)
      }

      return created
    },

    replaceForPeriod(periodId, holidays) {
      database.transaction(() => {
        database.run('DELETE FROM holiday WHERE on_call_period_id = ?', periodId)

        for (const holiday of holidays) {
          database.run(
            'INSERT INTO holiday (on_call_period_id, name, date) VALUES (?, ?, ?)',
            periodId,
            holiday.name,
            holiday.date
          )
        }
      })

      return repository.findByPeriodId(periodId)
    }
  }

  return repository
}
