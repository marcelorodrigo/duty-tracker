import { useToast } from '@nuxt/ui/composables'
import { defineMutation, defineQueryOptions, useMutation, useQueryCache } from '@pinia/colada'
import type { EngineerProfile, EngineerProfileInput } from '../../../contract/profile'
import { api, call, reportFailure } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'
import { nextGeneration, settleGeneration } from '~/utils/mutationGuard'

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
      if (context.generation !== undefined) {
        const isFinal = settleGeneration(key, context.generation)

        if (isFinal) {
          void queryCache.invalidateQueries({ key, exact: true })
        } else if (context.previous) {
          queryCache.setQueryData(key, context.previous)
        }
      }

      reportFailure(toast, error, 'Failed to save profile')
    },
    onSuccess: (updated: EngineerProfile, _request: EngineerProfileInput, context) => {
      if (context.generation !== undefined) {
        const isFinal = settleGeneration(key, context.generation)

        if (isFinal) {
          void queryCache.invalidateQueries({ key, exact: true })
        } else {
          queryCache.setQueryData(key, updated)
        }
      }

      toast.add({
        title: 'Profile saved',
        color: 'success',
        icon: 'i-lucide-check'
      })
    }
  })
})
