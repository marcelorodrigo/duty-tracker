import type { Database } from '../database'
import type { OnCallPeriodRecord, OnCallPeriodValues } from '../records'

export interface OnCallPeriodRepository {
  findAll(): OnCallPeriodRecord[]
  findById(id: number): OnCallPeriodRecord | undefined

  /** Inserts the period and returns it as stored, including the id the database assigned. */
  create(values: OnCallPeriodValues): OnCallPeriodRecord

  /** Deletes the period; its holidays and incidents go with it through the cascade. */
  deleteById(id: number): boolean
}

const COLUMNS = `id,
  start_date_time AS startDateTime,
  end_date_time   AS endDateTime,
  created_at      AS createdAt`

export function createOnCallPeriodRepository(database: Database): OnCallPeriodRepository {
  const repository: OnCallPeriodRepository = {
    findAll: () =>
      database.all<OnCallPeriodRecord>(
        `SELECT ${COLUMNS} FROM on_call_period ORDER BY start_date_time, id`
      ),

    findById: (id) =>
      database.get<OnCallPeriodRecord>(`SELECT ${COLUMNS} FROM on_call_period WHERE id = ?`, id),

    create(values) {
      const { lastInsertRowid } = database.run(
        `INSERT INTO on_call_period (start_date_time, end_date_time, created_at) VALUES (?, ?, ?)`,
        values.startDateTime,
        values.endDateTime,
        values.createdAt
      )

      const created = repository.findById(lastInsertRowid)

      if (created === undefined) {
        throw new Error(`on-call period ${lastInsertRowid} is missing right after it was inserted`)
      }

      return created
    },

    deleteById(id) {
      const { changes } = database.run('DELETE FROM on_call_period WHERE id = ?', id)

      return changes > 0
    }
  }

  return repository
}
