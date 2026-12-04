import { useToast } from '@nuxt/ui/composables'
import { defineMutation, defineQueryOptions, useMutation, useQueryCache } from '@pinia/colada'
import type { SetupStatus } from '../../../contract/setup'
import { api, call, reportFailure, reportSuccess } from '~/api'
import { invalidateStoreReads } from '~/queries/invalidate'
import { QUERY_KEYS } from '~/queries/keys'

/**
 * The first-run wizard's three operations (#504): the read the shell decides on, the write that
 * records the wizard ran, and the reset that takes the record and the store back to the seed.
 *
 * The read is a query so the reset can flip it: a screen that writes the status into the cache is how
 * the wizard disappears and reappears without a reload.
 */
export const setupStatusQuery = defineQueryOptions({
  key: QUERY_KEYS.setup.root(),
  query: () => call(() => api().setup.status())
})

/**
 * Finishing or skipping the wizard. The write answers the status, so the cache holds the operation's
 * answer rather than a guess, and the shell that reads it switches to the app in the same tick.
 *
 * No success toast: the wizard going away is the confirmation. A failure is toasted, because there is
 * nowhere on the screen it belongs.
 */
export const useCompleteSetup = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()
  const key = QUERY_KEYS.setup.root()

  return useMutation({
    mutation: () => call(() => api().setup.complete()),
    onSuccess: (status: SetupStatus) => {
      queryCache.setQueryData(key, status)
    },
    onError: (error: unknown) => {
      reportFailure(toast, error, 'Setup could not be finished')
    }
  })
})

/**
 * Back to the first run: the store is emptied to its seed and the record is cleared in one write, so
 * every cached read is stale and the wizard is due again as soon as the status lands.
 */
export const useResetSetup = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()
  const key = QUERY_KEYS.setup.root()

  return useMutation({
    mutation: () => call(() => api().setup.reset()),
    onSuccess: (status: SetupStatus) => {
      queryCache.setQueryData(key, status)
      invalidateStoreReads(queryCache)
      reportSuccess(toast, 'The app was reset')
    },
    onError: (error: unknown) => {
      reportFailure(toast, error, 'The app could not be reset')
    }
  })
})
