import type { PeriodId } from './inputs'

export interface PeriodDeleter {
  /** Returns whether a row was removed; the cascade takes its holidays and incidents with it. */
  deleteById(id: number): boolean
}

/**
 * `deleteOnCallPeriod` (#491) answers with nothing.
 *
 * The operation deletes nothing and reports nothing when the id is gone: repeating a delete is not
 * an error, and
 * the operation is the one place where "already deleted" and "deleted" are the same outcome.
 */
export function deleteOnCallPeriod(periods: PeriodDeleter) {
  return (input: PeriodId): void => {
    periods.deleteById(input.id)
  }
}
