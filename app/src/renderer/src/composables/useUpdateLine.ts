import { useQuery } from '@pinia/colada'
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { UpdateCheckResult } from '../../../contract/update'
import {
  updateStatusQuery,
  useCheckForUpdates,
  useRestartForUpdate
} from '~/queries/update'

export interface UseUpdateLineResult {
  /** The running build's version, or `null` until the read answers. */
  version: ComputedRef<string | null>
  /** The staged build's version, from the status read, so a dismissed notice does not hide it. */
  staged: ComputedRef<string | null>
  /** The last check's answer, printed beside the version once one has run. */
  checked: Ref<UpdateCheckResult | null>
  checking: ComputedRef<boolean>
  restarting: ComputedRef<boolean>
  error: ComputedRef<Error | null>
  check: () => Promise<void>
  restart: () => Promise<void>
}

/**
 * Settings → Data's update line (#612, `docs/design/states.md` § The update notice and first run).
 *
 * It is two facts and two actions: `Version 1.3.0`, and whichever sentence the updater can promise
 * — `1.4.0 is ready` with `Restart to update` while a build is staged, `1.3.0 is the latest
 * version` once a check has answered that nothing newer exists, or the failure's reason. The staged
 * version comes from the status read, not from a notification this pane may have missed, and the
 * dismissal in the source list's footer is deliberately not consulted: the installed version is not
 * the latest one, and saying otherwise would contradict the restart action beside it.
 */
export function useUpdateLine(): UseUpdateLineResult {
  const { state, data } = useQuery(() => ({ ...updateStatusQuery }))

  const checked = ref<UpdateCheckResult | null>(null)
  const { mutateAsync: checkForUpdates, isLoading: checking } = useCheckForUpdates()
  const { mutateAsync: restartForUpdate, isLoading: restarting } = useRestartForUpdate()

  return {
    version: computed(() => data.value?.version ?? null),
    staged: computed(() => data.value?.staged ?? null),
    checked,
    checking: computed(() => checking.value),
    restarting: computed(() => restarting.value),
    error: computed(() => (state.value.error as Error | null) ?? null),
    async check(): Promise<void> {
      try {
        checked.value = await checkForUpdates()
      } catch {
        // Toasted by the mutation. The line says the same sentence with no reason to add.
        checked.value = null
      }
    },
    async restart(): Promise<void> {
      try {
        await restartForUpdate()
      } catch {
        // Reported by the mutation; the line stays so the restart can be asked for again.
      }
    }
  }
}
