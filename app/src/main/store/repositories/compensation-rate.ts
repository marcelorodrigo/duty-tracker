import type { Database } from '../database'
import type { CompensationRateRecord, RateCategory } from '../records'

export interface CompensationRateRepository {
  /** Every rate, in id order: the three base rates first, then the allowance rows. */
  findAll(): CompensationRateRecord[]

  findByCategory(category: RateCategory): CompensationRateRecord[]

  /** Changes one allowance percentage, keeping whatever scale the caller supplies. */
  updatePercentage(id: number, percentage: string): boolean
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

export function createCompensationRateRepository(database: Database): CompensationRateRepository {
  return {
    findAll: () =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate ${ORDER}`
      ),

    findByCategory: (category) =>
      database.all<CompensationRateRecord>(
        `SELECT ${COLUMNS} FROM compensation_rate WHERE rate_category = ? ${ORDER}`,
        category
      ),

    updatePercentage(id, percentage) {
      const { changes } = database.run(
        'UPDATE compensation_rate SET percentage = ? WHERE id = ?',
        percentage,
        id
      )

      return changes > 0
    }
  }
}
