import { useQuery } from '@pinia/colada'
import { computed } from 'vue'
import type { SetupStatus } from '../../../contract/setup'
import { setupStatusQuery, useCompleteSetup } from '~/queries/setup'

/**
 * What the shell asks before it decides what to render (#504): whether the first-run wizard is due.
 *
 * The status is the store's answer, not a flag in the window, so a reset makes the wizard due again
 * without anything having to remember that. `complete` writes the record and puts the operation's
 * answer in the cache, which is what closes the wizard.
 */
export function useSetup() {
  const { data: status, isPending, error, refetch } = useQuery(() => ({ ...setupStatusQuery }))

  const { mutateAsync: complete, asyncStatus: completeStatus } = useCompleteSetup()

  return {
    /** `undefined` until the first answer arrives, so the shell never guesses which screen to show. */
    status: computed<SetupStatus | undefined>(() => status.value),
    pending: computed(() => isPending.value && status.value === undefined),
    error: computed(() => error.value ?? null),
    /** The write in flight, so the wizard can hold its buttons rather than send twice. */
    completing: computed(() => completeStatus.value === 'loading'),
    complete: async (): Promise<void> => {
      await complete()
    },
    /** Re-reads after a refusal. Takes no argument, so a click handler cannot pass `refetch`'s. */
    retry: async (): Promise<void> => {
      await refetch()
    }
  }
}
