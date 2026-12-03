import type { Database } from '../database'
import type {
  CompensationRateEdits,
  CompensationRateInsert,
  CompensationRateRecord,
  OvertimeDayType,
  RateCategory
} from '../records'

/**
 * One sort order, as the use case resolved it against the whitelist. The field names are the API's
 * (`timeFrom`), and `SORT_COLUMNS` below is the only place that maps them to columns, so a name the
 * whitelist let through cannot end up interpolated into the SQL as itself.
 */
export interface CompensationRateSort {
  readonly field: string
  readonly direction: 'ASC' | 'DESC'
}

export interface CompensationRatePage {
  readonly limit: number
  readonly offset: number
  readonly sorts: readonly CompensationRateSort[]
}

export interface CompensationRateRepository {
  /** Every rate, in id order: the three base rates first, then the allowance rows. */
  findAll(): CompensationRateRecord[]

  findById(id: number): CompensationRateRecord | undefined

  findByCategory(category: RateCategory): CompensationRateRecord[]

  /** The Java lookup the create validator runs: one day type's allowance slots. */
  findByCategoryAndOvertimeDayType(
    category: RateCategory,
    overtimeDayType: OvertimeDayType
  ): CompensationRateRecord[]

  /** One page, in the order asked for. The caller has already resolved and validated the sorts. */
  findPage(page: CompensationRatePage): CompensationRateRecord[]

  /** Every row, for `totalElements` and `totalPages`. */
  count(): number

  /** Inserts the rate and returns it as stored, including the id the database assigned. */
  create(values: CompensationRateInsert): CompensationRateRecord

  /** Rewrites the label and the percentage; the slot, its day type and its category stay. */
  update(id: number, edits: CompensationRateEdits): boolean

  /** Deletes the rate; the unique index is what makes the slot available again. */
  deleteById(id: number): boolean
}

const COLUMNS = `id,
  rate_category     AS rateCategory,
  overtime_day_type AS overtimeDayType,
  label,
  time_from         AS timeFrom,
  time_to           AS timeTo,
  percentage`

// Id order, which is the order the seed wrote the rows in - the base rates first, then the 24
// weekday slots from midnight, then Saturday's, then Sunday/holiday's - and the order the Java
// export emitted them in. A screen that wants another order sorts the list it already has.
const ORDER = 'ORDER BY id'

/**
 * The columns the whitelist's field names map to, and how each one has to be compared to reproduce
 * Java's sort on the typed column rather than on the stored text.
 *
 * - `percentage` is NUMERIC in Postgres and TEXT here: as text, `'75.0000'` sorts above `'100.0000'`,
 *   so the expression casts it. REAL is exact for ordering at this column's scale and range.
 * - a nullable column orders NULLs where Postgres put them: last for ASC, first for DESC. SQLite's
 *   bare ORDER BY does the opposite for ASC, which the base rates would show.
 */
const SORT_COLUMNS: Record<string, { readonly expression: string; readonly nullable?: true }> = {
  id: { expression: 'id' },
  rateCategory: { expression: 'rate_category' },
  overtimeDayType: { expression: 'overtime_day_type', nullable: true },
  label: { expression: 'label' },
  timeFrom: { expression: 'time_from', nullable: true },
  timeTo: { expression: 'time_to', nullable: true },
  percentage: { expression: 'CAST(percentage AS REAL)' }
}

export function createCompensationRateRepository(database: Database): CompensationRateRepository {
  const repository: CompensationRateRepository = {
    findAll: () =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate ${ORDER}`
      ),

    findById: (id) =>
      database.get<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate WHERE id = ?`,
        id
      ),

    findByCategory: (category) =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate WHERE rate_category = ? ${ORDER}`,
        category
      ),

    findByCategoryAndOvertimeDayType: (category, overtimeDayType) =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate
          WHERE rate_category = ? AND overtime_day_type = ?
          ${ORDER}`,
        category,
        overtimeDayType
      ),

    findPage: ({ limit, offset, sorts }) =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate ORDER BY ${orderBy(sorts)} LIMIT ? OFFSET ?`,
        limit,
        offset
      ),

    count: () =>
      database.get<{ total: number }>('SELECT COUNT(*) AS total FROM compensation_rate')?.total ??
      0,

    create(values) {
      const { lastInsertRowid } = database.run(
        `INSERT INTO compensation_rate
           (rate_category, overtime_day_type, label, time_from, time_to, percentage)
         VALUES (?, ?, ?, ?, ?, ?)`,
        values.rateCategory,
        values.overtimeDayType,
        values.label,
        values.timeFrom,
        values.timeTo,
        values.percentage
      )

      const created = repository.findById(lastInsertRowid)

      if (created === undefined) {
        throw new Error(`compensation rate ${lastInsertRowid} is missing right after it was inserted`)
      }

      return created
    },

    update(id, edits) {
      const { changes } = database.run(
        'UPDATE compensation_rate SET label = ?, percentage = ? WHERE id = ?',
        edits.label,
        edits.percentage,
        id
      )

      return changes > 0
    },

    deleteById(id) {
      const { changes } = database.run('DELETE FROM compensation_rate WHERE id = ?', id)

      return changes > 0
    }
  }

  return repository
}

/** `ORDER BY` cannot take a placeholder, so only a column this table declares ever reaches the SQL. */
function orderBy(sorts: readonly CompensationRateSort[]): string {
  if (sorts.length === 0) {
    throw new Error('a page needs at least one sort order; the use case supplies the default')
  }

  return sorts
    .map(({ field, direction }) => {
      const sort = SORT_COLUMNS[field]

      if (sort === undefined) {
        throw new Error(`cannot sort on ${field}: it is not a column of compensation_rate`)
      }

      const descending = direction === 'DESC'
      const nulls = sort.nullable === true ? (descending ? ' NULLS FIRST' : ' NULLS LAST') : ''

      return `${sort.expression} ${descending ? 'DESC' : 'ASC'}${nulls}`
    })
    .join(', ')
}
