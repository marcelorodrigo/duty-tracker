import { useToast } from '@nuxt/ui/composables'
import { defineMutation, defineQueryOptions, useMutation, useQueryCache } from '@pinia/colada'
import type { Holiday } from '../../../contract/on-call-period'
import { api, call, reportFailure } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'
import { nextGeneration, settleGeneration } from '~/utils/mutationGuard'

export const holidaysQuery = (periodId: number) =>
  defineQueryOptions({
    key: QUERY_KEYS.holidays.byPeriod(periodId),
    query: () => call(() => api().onCallPeriods.getHolidays({ id: periodId }))
  })

export interface SaveHolidaysVars {
  periodId: number
  holidays: Holiday[]
}

export const useSaveHolidays = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  return useMutation({
    onMutate: (vars: SaveHolidaysVars) => {
      const key = QUERY_KEYS.holidays.byPeriod(vars.periodId)
      const previous = queryCache.getQueryData<Holiday[]>(key)

      queryCache.setQueryData(key, vars.holidays)

      return {
        previous: previous ?? null,
        periodId: vars.periodId,
        generation: nextGeneration(key)
      }
    },
    mutation: (vars: SaveHolidaysVars) =>
      call(() =>
        api().onCallPeriods.replaceHolidays({ id: vars.periodId, holidays: vars.holidays })
      ),
    onError: (error: unknown, _vars: SaveHolidaysVars, context) => {
      if (context.generation !== undefined && context.periodId !== undefined) {
        const key = QUERY_KEYS.holidays.byPeriod(context.periodId)
        const isFinal = settleGeneration(key, context.generation)

        if (isFinal) {
          void queryCache.invalidateQueries({ key, exact: true })
        } else if (context.previous) {
          queryCache.setQueryData(key, context.previous)
        }
      }

      reportFailure(toast, error, 'Failed to save holidays')
    },
    onSuccess: (saved: Holiday[], _vars: SaveHolidaysVars, context) => {
      if (context.generation !== undefined && context.periodId !== undefined) {
        const key = QUERY_KEYS.holidays.byPeriod(context.periodId)
        const isFinal = settleGeneration(key, context.generation)

        if (isFinal) {
          void queryCache.invalidateQueries({ key, exact: true })
        } else {
          queryCache.setQueryData(key, saved)
        }
      }

      toast.add({
        title: 'Holidays saved',
        color: 'success',
        icon: 'i-lucide-check'
      })
    }
  })
})
