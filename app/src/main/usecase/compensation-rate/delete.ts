import {
  CompensationRateNotFoundError,
  ProtectedCompensationRateError
} from '../../domain/errors'
import type { RateRow } from './response'

export interface RateDeleter {
  findById(id: number): RateRow | undefined

  /** Returns whether a row was removed. */
  deleteById(id: number): boolean
}

/**
 * `deleteCompensationRate` (#490) answers with nothing.
 *
 * Only `OVERTIME_ALLOWANCE` rows may go; the three base rates are the whole calculation's inputs and
 * are refused by id. A delete of a row that does not exist answers the not-found code the update
 * uses. A missing rate returns a not-found refusal the window can show.
 */
export function deleteCompensationRate(rates: RateDeleter) {
  return (input: { readonly id: number }): void => {
    const rate = rates.findById(input.id)

    if (rate === undefined) {
      throw new CompensationRateNotFoundError(`Rate not found: ${input.id}`)
    }

    if (rate.rateCategory !== 'OVERTIME_ALLOWANCE') {
      throw new ProtectedCompensationRateError(rate.id)
    }

    rates.deleteById(rate.id)
  }
}
