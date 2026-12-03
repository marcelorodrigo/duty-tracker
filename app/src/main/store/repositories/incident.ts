import type { Database } from '../database'
import type { IncidentRecord, IncidentValues } from '../records'

/**
 * One sort order, as the use case resolved it against the whitelist. The field names are the API's
 * (`startDateTime`), and `SORT_COLUMNS` below is the only place that maps them to columns, so a name
 * the whitelist let through cannot end up interpolated into the SQL as itself.
 */
export interface IncidentSort {
  readonly field: string
  readonly direction: 'ASC' | 'DESC'
}

export interface IncidentPage {
  readonly limit: number
  readonly offset: number
  readonly sorts: readonly IncidentSort[]
  /** One period's incidents, or every incident in the store when null (the Java filter's absence). */
  readonly onCallPeriodId: number | null
}

export interface IncidentRepository {
  findByPeriodId(periodId: number): IncidentRecord[]
  findById(id: number): IncidentRecord | undefined

  /** One page, in the order asked for. The caller has already resolved and validated the sorts. */
  findPage(page: IncidentPage): IncidentRecord[]

  /** Every row, or one period's rows, for `totalElements` and `totalPages`. */
  count(onCallPeriodId: number | null): number

  /** Inserts the incident and returns it as stored, including the id the database assigned. */
  create(values: Omit<IncidentRecord, 'id'>): IncidentRecord

  /** Rewrites the editable columns; the period and the creation time stay as they were. */
  update(id: number, values: IncidentValues): boolean

  /**
   * The Java query `i.startDateTime < :end AND i.endDateTime > :start`, with the row under update
   * excluded. The bounds are strict, so two incidents that share a boundary do not overlap.
   */
  existsOverlapping(
    onCallPeriodId: number,
    start: string,
    end: string,
    excludeId: number | null
  ): boolean

  deleteById(id: number): boolean
}

const COLUMNS = `id,
  on_call_period_id AS onCallPeriodId,
  name,
  start_date_time   AS startDateTime,
  end_date_time     AS endDateTime,
  created_at        AS createdAt`

const SORT_COLUMNS: Record<string, string> = {
  id: 'id',
  onCallPeriodId: 'on_call_period_id',
  name: 'name',
  startDateTime: 'start_date_time',
  endDateTime: 'end_date_time',
  createdAt: 'created_at'
}

export function createIncidentRepository(database: Database): IncidentRepository {
  const repository: IncidentRepository = {
    findByPeriodId: (periodId) =>
      database.all<IncidentRecord>(
        `SELECT ${COLUMNS} FROM incident WHERE on_call_period_id = ? ORDER BY start_date_time, id`,
        periodId
      ),

    findById: (id) =>
      database.get<IncidentRecord>(`SELECT ${COLUMNS} FROM incident WHERE id = ?`, id),

    findPage: ({ limit, offset, sorts, onCallPeriodId }) =>
      database.all<IncidentRecord>(
        `SELECT ${COLUMNS} FROM incident
          WHERE (? IS NULL OR on_call_period_id = ?)
          ORDER BY ${orderBy(sorts)} LIMIT ? OFFSET ?`,
        onCallPeriodId,
        onCallPeriodId,
        limit,
        offset
      ),

    count: (onCallPeriodId) =>
      database.get<{ total: number }>(
        'SELECT COUNT(*) AS total FROM incident WHERE (? IS NULL OR on_call_period_id = ?)',
        onCallPeriodId,
        onCallPeriodId
      )?.total ?? 0,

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

    existsOverlapping: (onCallPeriodId, start, end, excludeId) =>
      database.get<{ overlapping: number }>(
        `SELECT EXISTS (
           SELECT 1 FROM incident
           WHERE on_call_period_id = ?
             AND start_date_time < ?
             AND end_date_time > ?
             AND (? IS NULL OR id <> ?)
         ) AS overlapping`,
        onCallPeriodId,
        end,
        start,
        excludeId,
        excludeId
      )?.overlapping === 1,

    deleteById(id) {
      const { changes } = database.run('DELETE FROM incident WHERE id = ?', id)

      return changes > 0
    }
  }

  return repository
}

/** `ORDER BY` cannot take a placeholder, so only a column this table declares ever reaches the SQL. */
function orderBy(sorts: readonly IncidentSort[]): string {
  if (sorts.length === 0) {
    throw new Error('a page needs at least one sort order; the use case supplies the default')
  }

  return sorts
    .map(({ field, direction }) => {
      const column = SORT_COLUMNS[field]

      if (column === undefined) {
        throw new Error(`cannot sort on ${field}: it is not a column of incident`)
      }

      return `${column} ${direction === 'DESC' ? 'DESC' : 'ASC'}`
    })
    .join(', ')
}
