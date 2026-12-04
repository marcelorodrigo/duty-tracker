import type { QueryCache } from '@pinia/colada'
import { QUERY_KEYS } from '~/queries/keys'

/**
 * Every cached read the store answers, which is what a write that replaces the whole store leaves
 * stale: the legacy import writes all five tables (#498) and the first-run reset empties them (#504).
 * A narrower rule would leave a screen showing rows that are no longer there.
 *
 * A new resource belongs in this list for the same reason it belongs in `keys.ts`.
 */
export function invalidateStoreReads(queryCache: QueryCache): void {
  for (const key of [
    QUERY_KEYS.profile.root(),
    QUERY_KEYS.compensationRates.root(),
    QUERY_KEYS.onCallPeriods.root(),
    QUERY_KEYS.holidays.root(),
    QUERY_KEYS.incidents.root(),
    QUERY_KEYS.earnings.root(),
    QUERY_KEYS.onCallPeriodReport.root(),
    QUERY_KEYS.calendarFeed.root()
  ]) {
    void queryCache.invalidateQueries({ key })
  }
}
