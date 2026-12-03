import { useQuery } from '@pinia/colada'
import { computed } from 'vue'
import { nowQuery } from '~/queries/clock'

/**
 * What "now" is, according to the main process: the Amsterdam wall clock to the minute. A screen
 * asks for this instead of building a `Date`, because the renderer may not read the clock and the
 * business zone is the only one the app means.
 */
export function useNow() {
  const { data, asyncStatus } = useQuery(() => ({ ...nowQuery }))

  return {
    /** `null` until the answer arrives, so a caller never labels a period against a guessed time. */
    now: computed(() => data.value?.now ?? null),
    pending: computed(() => asyncStatus.value === 'loading')
  }
}
