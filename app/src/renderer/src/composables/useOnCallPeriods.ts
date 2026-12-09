import { computed, watch, type Ref } from 'vue'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import { useInfiniteList } from '~/composables/useInfiniteList'
import { useNow } from '~/composables/useNow'
import { useOnCallPeriodDelete } from '~/composables/useOnCallPeriodDelete'
import { usePeriodListRevision } from '~/composables/usePeriodListRevision'
import { fetchOnCallPeriodsPage } from '~/queries/onCallPeriods'
import { periodStatus, type PeriodStatus } from '~/utils/dates'

/** The two orders the past list offers, as the operation's app pagination syntax. */
export type OnCallPeriodSort = 'newest' | 'oldest'

const SORT_PARAMETER: Record<OnCallPeriodSort, string> = {
  newest: '-startDateTime',
  oldest: 'startDateTime'
}

export interface UseOnCallPeriodsOptions {
  /** Reactive because the ledger's column header changes it; a change reloads from page 0. */
  sort?: Ref<OnCallPeriodSort>
  /**
   * Walk the pages until the active-or-next period is decided. Only the destinations that name one
   * period want this: the ledger loads a page at a time, as the reader scrolls.
   */
  findCurrent?: boolean
}

/**
 * The paged period list plus the split the home and past screens render (#500): the ones that have
 * not ended, and the ones that have, each ordered the way the operation answered.
 *
 * The split needs the clock, so it comes from `clock:now`; until that answer arrives both lists are
 * empty rather than guessed. The delete confirmation lives here too, because both screens offer it.
 */
export function useOnCallPeriods(options: UseOnCallPeriodsOptions = {}) {
  const sortParameter = computed(() =>
    options.sort === undefined ? undefined : SORT_PARAMETER[options.sort.value]
  )

  const {
    items: periods,
    pending,
    error,
    hasMore,
    loadNext,
    reset,
    sentinelRef
  } = useInfiniteList<OnCallPeriod>({
    fetchPage: (page, size) => fetchOnCallPeriodsPage(page, size, sortParameter.value)
  })

  const { now, error: nowError, retry: retryNow } = useNow()

  function statusOf(period: OnCallPeriod): PeriodStatus | null {
    return now.value === null
      ? null
      : periodStatus(period.startDateTime, period.endDateTime, now.value)
  }

  const activePeriods = computed(() =>
    now.value === null
      ? []
      : periods.value.filter((period) => {
        const status = statusOf(period)

        return status === 'active' || status === 'scheduled'
      })
  )

  const pastPeriods = computed(() =>
    now.value === null ? [] : periods.value.filter((period) => statusOf(period) === 'past')
  )

  /**
   * The period the home screen calls "current": the one in progress, or — when none is — the next
   * handover. The operation orders newest first, so the next scheduled period is the last of its
   * group.
   */
  const currentPeriod = computed<OnCallPeriod | null>(() => {
    const active = activePeriods.value.filter((period) => statusOf(period) === 'active')

    if (active.length > 0) {
      return active[0] ?? null
    }

    return activePeriods.value.at(-1) ?? null
  })

  // The operation is not filtered by status, so the active-or-next period can sit below a run of
  // future ones. Keep asking for pages until an active period (it wins) or a past period (the walk
  // has passed every candidate) turns up, or the list ends. The clock gates it: with no wall time
  // nothing can be classified, so every page would look like it held no candidate and the loop would
  // walk the whole list before the clock had answered.
  const hasActive = computed(() =>
    activePeriods.value.some((period) => statusOf(period) === 'active')
  )

  watch(
    () =>
      [
        pending.value,
        error.value,
        hasMore.value,
        pastPeriods.value.length,
        hasActive.value,
        now.value
      ] as const,
    async ([isPending, failure, more, pastCount, active, clock]) => {
      if (
        options.findCurrent === true &&
        !isPending &&
        failure === null &&
        clock !== null &&
        more &&
        pastCount === 0 &&
        !active
      ) {
        await loadNext()
      }
    }
  )

  // A new order is a new list: the pages already accumulated were sorted the other way.
  watch(sortParameter, () => {
    reset()
    void loadNext()
  })

  // A period write — a deleted row, or a delete from the sheet above the list — leaves the
  // accumulated pages stale, so the list starts again from the first page.
  watch(usePeriodListRevision(), async () => {
    reset()
    await loadNext()
  })

  const deletion = useOnCallPeriodDelete()

  return {
    periods,
    activePeriods,
    pastPeriods,
    currentPeriod,
    pending,
    error,
    hasMore,
    loadNext,
    reset,
    sentinelRef,
    now,
    nowError,
    retryNow,
    statusOf,
    deletion
  }
}
