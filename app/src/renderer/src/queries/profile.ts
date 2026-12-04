import { useToast } from '@nuxt/ui/composables'
import { defineMutation, defineQueryOptions, useMutation, useQueryCache } from '@pinia/colada'
import type { EngineerProfile, EngineerProfileInput } from '../../../contract/profile'
import { api, call, reportFailure, reportSuccess } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'
import { nextGeneration, reconcileWrite } from '~/utils/mutationGuard'

export const profileQuery = defineQueryOptions({
  key: QUERY_KEYS.profile.root(),
  query: () => call(() => api().profile.get())
})

/** The request's defined values only, so an omitted field does not wipe the cached one. */
function patchOf(request: EngineerProfileInput): Partial<EngineerProfile> {
  const patch: Record<string, unknown> = {}

  for (const [field, value] of Object.entries(request)) {
    if (value !== undefined && value !== null) {
      patch[field] = value
    }
  }

  return patch as Partial<EngineerProfile>
}

export const useUpdateProfile = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  const key = QUERY_KEYS.profile.root()

  return useMutation({
    onMutate: (request: EngineerProfileInput) => {
      const previous = queryCache.getQueryData<EngineerProfile>(key)

      if (previous) {
        queryCache.setQueryData(key, { ...previous, ...patchOf(request) })
      }

      return { previous: previous ?? null, generation: nextGeneration(key) }
    },
    mutation: (request: EngineerProfileInput) => call(() => api().profile.update(request)),
    onError: (error: unknown, _request: EngineerProfileInput, context) => {
      reconcileWrite(queryCache, key, context.generation, { previous: context.previous })
      reportFailure(toast, error, 'Failed to save profile')
    },
    onSuccess: (updated: EngineerProfile, _request: EngineerProfileInput, context) => {
      reconcileWrite(queryCache, key, context.generation, { confirmed: updated })
      reportSuccess(toast, 'Profile saved')

      // Every calculation prices work with the profile's window and working days, so the cached ones
      // are stale: a period's day entries and earnings, its report, and each incident's overtime.
      // The calendar-feed preview reads the profile's URL, so it is stale too. The queries on screen
      // refetch; the rest are marked stale for their next reader.
      for (const stale of [
        QUERY_KEYS.earnings.root(),
        QUERY_KEYS.onCallPeriodReport.root(),
        QUERY_KEYS.incidents.root(),
        QUERY_KEYS.calendarFeed.root()
      ]) {
        void queryCache.invalidateQueries({ key: stale })
      }
    }
  })
})
