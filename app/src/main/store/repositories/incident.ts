import type { Database } from '../database'
import type { IncidentRecord, IncidentValues } from '../records'

export interface IncidentRepository {
  findByPeriodId(periodId: number): IncidentRecord[]
  findById(id: number): IncidentRecord | undefined

  /** Inserts the incident and returns it as stored, including the id the database assigned. */
  create(values: Omit<IncidentRecord, 'id'>): IncidentRecord

  /** Rewrites the editable columns; the period and the creation time stay as they were. */
  update(id: number, values: IncidentValues): boolean

  deleteById(id: number): boolean
}

const COLUMNS = `id,
  on_call_period_id AS onCallPeriodId,
  name,
  start_date_time   AS startDateTime,
  end_date_time     AS endDateTime,
  created_at        AS createdAt`

export function createIncidentRepository(database: Database): IncidentRepository {
  const repository: IncidentRepository = {
    findByPeriodId: (periodId) =>
      database.all<IncidentRecord>(
        `SELECT ${COLUMNS} FROM incident WHERE on_call_period_id = ? ORDER BY start_date_time, id`,
        periodId
      ),

    findById: (id) =>
      database.get<IncidentRecord>(`SELECT ${COLUMNS} FROM incident WHERE id = ?`, id),

    create(values) {
      const { lastInsertRowid } = database.run(
        `INSERT INTO incident (on_call_period_id, name, start_date_time, end_date_time, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        values.onCallPeriodId,
        values.name,
        values.startDateTime,
        values.endDateTime,
        values.createdAt
      )

      const created = repository.findById(lastInsertRowid)

      if (created === undefined) {
        throw new Error(`incident ${lastInsertRowid} is missing right after it was inserted`)
      }

      return created
    },

    update(id, values) {
      const { changes } = database.run(
        `UPDATE incident SET name = ?, start_date_time = ?, end_date_time = ? WHERE id = ?`,
        values.name,
        values.startDateTime,
        values.endDateTime,
        id
      )

      return changes > 0
    },

    deleteById(id) {
      const { changes } = database.run('DELETE FROM incident WHERE id = ?', id)

      return changes > 0
    }
  }

  return repository
}
