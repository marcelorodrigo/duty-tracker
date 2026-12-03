import { useToast } from '@nuxt/ui/composables'
import { defineMutation, defineQueryOptions, useMutation, useQueryCache } from '@pinia/colada'
import type { CompensationRateList } from '../../../contract/compensation-rate'
import { api, call, reportFailure, reportSuccess } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'
import { nextGeneration, reconcileWrite } from '~/utils/mutationGuard'

export const compensationRatesQuery = defineQueryOptions({
  key: QUERY_KEYS.compensationRates.root(),
  query: () => call(() => api().compensationRates.list({ page: 0, size: 100 }))
})

export interface UpdateCompensationRateVars {
  id: number
  label: string
  /** The exact decimal the column keeps, `'50.0000'`. */
  percentage: string
}

export const useUpdateCompensationRate = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  const key = QUERY_KEYS.compensationRates.root()

  return useMutation({
    onMutate: (vars: UpdateCompensationRateVars) => {
      // A read already on its way could answer after this edit and overwrite it; stop it first, so
      // the snapshot below is the value this write is responsible for restoring.
      queryCache.cancelQueries({ key, exact: true })

      const previous = queryCache.getQueryData<CompensationRateList>(key)

      if (previous) {
        const content = previous.content.map((rate) =>
          rate.id === vars.id ? { ...rate, percentage: vars.percentage } : rate
        )
        queryCache.setQueryData(key, { ...previous, content })
      }

      return { previous: previous ?? null, generation: nextGeneration(key) }
    },
    mutation: (vars: UpdateCompensationRateVars) =>
      call(() =>
        api().compensationRates.update({
          id: vars.id,
          label: vars.label,
          percentage: vars.percentage
        })
      ),
    onError: (error: unknown, _vars: UpdateCompensationRateVars, context) => {
      reconcileWrite(queryCache, key, context.generation, { previous: context.previous })
      reportFailure(toast, error, 'Failed to save allowance rate')
    },
    onSuccess: (_rate: unknown, _vars: UpdateCompensationRateVars, context) => {
      // The mutation answers one row, not the page the cache holds; the refetch is what confirms it.
      reconcileWrite(queryCache, key, context.generation)
      reportSuccess(toast, 'Saved')
    }
  })
})
