import { useQuery } from '@pinia/colada'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { onCallPeriodQuery } from '~/queries/onCallPeriods'

/** One period with its holidays, for the detail screen and the form an edit starts from. */
export function useOnCallPeriod(periodId: MaybeRefOrGetter<number>) {
  const { state, data: period, asyncStatus, refetch } = useQuery(() => ({
    ...onCallPeriodQuery(toValue(periodId))
  }))

  const pending = computed(() => asyncStatus.value === 'loading')
  const error = computed(() => (state.value.error as Error | null) ?? null)

  return { period, pending, error, refetch }
}
