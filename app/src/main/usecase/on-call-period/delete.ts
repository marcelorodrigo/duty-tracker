import type { PeriodId } from './inputs'

export interface PeriodDeleter {
  /** Returns whether a row was removed; the cascade takes its holidays and incidents with it. */
  deleteById(id: number): boolean
}

/**
 * `DeleteOnCallPeriodUseCase` (#491), which answers with nothing — the Java endpoint replied 204.
 *
 * Java's `deleteById` threw out of Spring Data when the id was gone and the API turned that into a
 * 500. The port deletes nothing and reports nothing instead: repeating a delete is not an error, and
 * the operation is the one place where "already deleted" and "deleted" are the same outcome.
 */
export function deleteOnCallPeriod(periods: PeriodDeleter) {
  return (input: PeriodId): void => {
    periods.deleteById(input.id)
  }
}
