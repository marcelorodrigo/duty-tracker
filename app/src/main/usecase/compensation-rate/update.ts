import type { CompensationRate, CompensationRateEdit } from '../../../contract/compensation-rate'
import { validateRatePercentage } from '../../domain/compensation-rate'
import { CompensationRateNotFoundError } from '../../domain/errors'
import { toRateResponse, type RateRow } from './response'

export interface RateUpdater {
  findById(id: number): RateRow | undefined

  update(id: number, edits: { readonly label: string; readonly percentage: string }): boolean
}

/**
 * `UpdateCompensationRateUseCase` (#490): the percentage and the label are the only editable values,
 * because the Java request carried only those two — the slot, its day type and its category are what
 * the row is.
 *
 * The percentage rule runs before the lookup, as the Java validator ordered it: an invalid payload on
 * a table with no such row answers the field rule, not the missing rate.
 */
export function updateCompensationRate(rates: RateUpdater) {
  return (input: CompensationRateEdit): CompensationRate => {
    const percentage = validateRatePercentage(input.percentage)
    const existing = rates.findById(input.id)

    if (existing === undefined) {
      throw new CompensationRateNotFoundError(`Rate not found: ${input.id}`)
    }

    rates.update(existing.id, { label: input.label, percentage })

    const saved = rates.findById(existing.id)

    if (saved === undefined) {
      throw new Error(`compensation rate ${existing.id} is missing right after it was updated`)
    }

    return toRateResponse(saved)
  }
}
