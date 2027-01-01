import { computed, watch, type Ref } from 'vue'
import type { OnCallPeriod } from '~/contract/on-call-period'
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
   * Walk the pages until the active-or-next period is decided or the list ends. `Current` needs the
   * walk to finish before it can tell whether a period is active; the calendar-feed pane names the
   * active-or-next period; the ledger loads a page at a time, as the reader scrolls.
   */
  findCurrent?: boolean
}

/**
 * The paged period list plus the splits the home and past screens render (#500): the period in
 * progress, the scheduled periods (nearest handover first) and the ended ones (newest first).
 *
 * The split needs the clock, so it comes from `clock:now`; until that answer arrives every list is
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
    hasLoaded,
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

  function periodsWithStatus(status: PeriodStatus): OnCallPeriod[] {
    if (now.value === null) {
      return []
    }

    return periods.value.filter((period) => statusOf(period) === status)
  }

  const activePeriod = computed<OnCallPeriod | null>(
    () => periodsWithStatus('active')[0] ?? null
  )

  const upcomingPeriods = computed(() =>
    periodsWithStatus('scheduled').sort((left, right) =>
      left.startDateTime.localeCompare(right.startDateTime)
    )
  )

  const pastPeriods = computed(() =>
    periodsWithStatus('past').sort((left, right) =>
      right.startDateTime.localeCompare(left.startDateTime)
    )
  )

  /**
   * Whether the walk that answers "which period is current" has finished. An active period settles
   * it; so does the first ended period, because every later page is older and cannot hold one; and
   * so does the end of the list. A failure is not completion — the pages it left unread may still
   * hold the active period — and neither is a page that only held future periods.
   */
  const currentLookupComplete = computed(
    () =>
      now.value !== null &&
      error.value === null &&
      !pending.value &&
      (activePeriod.value !== null || pastPeriods.value.length > 0 || !hasMore.value)
  )

  /**
   * The active-or-next period: the one in progress, or — when none is — the nearest handover. The
   * calendar-feed pane logs incidents on this period, so the scheduled fallback is only offered
   * once the lookup is complete: until then an unread page may still hold the period in progress,
   * and naming the next handover would be wrong. `Current` branches on `activePeriod` itself.
   */
  const currentPeriod = computed<OnCallPeriod | null>(() => {
    if (activePeriod.value !== null) {
      return activePeriod.value
    }

    if (options.findCurrent === true && !currentLookupComplete.value) {
      return null
    }

    return upcomingPeriods.value[0] ?? null
  })

  // The operation is not filtered by status, so the active-or-next period can sit below a run of
  // future ones. Keep asking for pages until an active period (it wins) or a past period (the walk
  // has passed every candidate) turns up, or the list ends. The clock gates it: with no wall time
  // nothing can be classified, so every page would look like it held no candidate and the loop would
  // walk the whole list before the clock had answered.
  watch(
    () =>
      [
        pending.value,
        error.value,
        hasMore.value,
        pastPeriods.value.length,
        activePeriod.value?.id ?? null,
        now.value
      ] as const,
    async ([isPending, failure, more, pastCount, activeId, clock]) => {
      if (
        options.findCurrent === true &&
        !isPending &&
        failure === null &&
        clock !== null &&
        more &&
        pastCount === 0 &&
        activeId === null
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
    activePeriod,
    upcomingPeriods,
    pastPeriods,
    currentPeriod,
    currentLookupComplete,
    pending,
    error,
    hasMore,
    hasLoaded,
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
