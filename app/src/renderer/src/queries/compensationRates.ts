import { useToast } from '@nuxt/ui/composables'
import {
  defineMutation,
  defineQueryOptions,
  useMutation,
  useQueryCache,
  type QueryCache
} from '@pinia/colada'
import type { CompensationRateList } from '../../../contract/compensation-rate'
import type { OperationInput } from '../../../contract/operations'
import { api, call, reportFailure, reportSuccess } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'
import { nextGeneration, reconcileWrite } from '~/utils/mutationGuard'

export const compensationRatesQuery = defineQueryOptions({
  key: QUERY_KEYS.compensationRates.root(),
  query: () => call(() => api().compensationRates.list({ page: 0, size: 100 }))
})

/**
 * Every allowance percentage prices overtime, so an edit makes the cached calculations stale: the
 * day entries and earnings, the MyHR report and each incident's overtime. The queries on screen
 * refetch; the rest are marked stale for their next reader. The standby rates in the same table are
 * read again by the earnings and report operations themselves, so those two are covered either way.
 */
function invalidateCalculations(queryCache: QueryCache): void {
  for (const key of [
    QUERY_KEYS.earnings.root(),
    QUERY_KEYS.onCallPeriodReport.root(),
    QUERY_KEYS.incidents.root()
  ]) {
    void queryCache.invalidateQueries({ key })
  }
}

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
      invalidateCalculations(queryCache)
    }
  })
})

export type CreateCompensationRateVars = OperationInput<'compensationRates:create'>

/**
 * A create answers one row, so the cached page is marked stale rather than patched: the new slot's
 * place among the 72 is the list operation's ordering, not this mutation's guess.
 *
 * A refusal that names a field (`VALIDATION_FAILED`) belongs to the add form that sent it and is
 * rethrown there. The duplicate the table's unique index answers names no field, so the toast here
 * carries Java's message — the day type and the slot — and the form prints the same sentence beside
 * the inputs it is about, which is where a person looks after pressing Add.
 */
export const useCreateCompensationRate = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  const key = QUERY_KEYS.compensationRates.root()

  return useMutation({
    mutation: (vars: CreateCompensationRateVars) =>
      call(() => api().compensationRates.create(vars)),
    onSuccess: () => {
      void queryCache.invalidateQueries({ key, exact: true })
      reportSuccess(toast, 'Allowance slot added')
      invalidateCalculations(queryCache)
    },
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to add allowance slot')
  })
})
