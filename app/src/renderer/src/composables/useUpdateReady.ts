import { onScopeDispose, ref, type Ref } from 'vue'
import { api, call } from '~/api'
import { appCommandSchema } from '../../../contract/commands'

export interface UpdateReady {
  /** The staged version, or `null` while no update is waiting. */
  readonly version: Ref<string | null>
  readonly restarting: Ref<boolean>
  /** Ask main to swap the bundle and relaunch; the window goes away with the process. */
  restart(): Promise<void>
  /** Hide the banner without touching the staged update. */
  dismiss(): void
}

/**
 * The window's side of the updater (#507). Main stages and verifies the bundle in the background and
 * sends `update-ready`; this turns that into the non-blocking banner. The banner is the whole point
 * of the check being quiet: a user with a half-filled form is never restarted under it.
 */
export function useUpdateReady(): UpdateReady {
  const version = ref<string | null>(null)
  const restarting = ref(false)

  const stop = window.api.commands.on((command) => {
    const parsed = appCommandSchema.safeParse(command)

    if (parsed.success && parsed.data.type === 'update-ready') {
      version.value = parsed.data.version
    }
  })

  onScopeDispose(stop)

  return {
    version,
    restarting,
    async restart() {
      restarting.value = true

      try {
        await call(() => api().update.restart())
      } finally {
        // The app quits on the main side, so this only matters when the swap could not start.
        restarting.value = false
      }
    },
    dismiss() {
      version.value = null
    }
  }
}
