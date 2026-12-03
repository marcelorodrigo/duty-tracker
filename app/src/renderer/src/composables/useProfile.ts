import { useQuery } from '@pinia/colada'
import { computed } from 'vue'
import type { EngineerProfileInput } from '../../../contract/profile'
import { rethrowValidationFailure } from '~/api'
import { profileQuery, useUpdateProfile } from '~/queries/profile'

export function useProfile() {
  const {
    state: profileState,
    data: profile,
    asyncStatus
  } = useQuery(() => ({ ...profileQuery }))

  const pending = computed(() => asyncStatus.value === 'loading')
  const error = computed(() => (profileState.value.error as Error | null) ?? null)

  const { mutateAsync } = useUpdateProfile()

  async function save(request: EngineerProfileInput): Promise<void> {
    try {
      await mutateAsync(request)
    } catch (error) {
      // A validation failure is the form's: it carries the field details. Everything else was
      // toasted when the mutation settled.
      rethrowValidationFailure(error)
    }
  }

  return { profile, pending, error, save }
}
