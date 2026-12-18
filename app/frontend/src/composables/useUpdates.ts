import { defineStore } from 'pinia'
import { computed, onScopeDispose, watch, ref, type ComputedRef, type Ref } from 'vue'
import { api, call, reportFailure } from '~/api'
import {
  UPDATE_NOTICE_ERROR,
  UPDATE_NOTICE_UP_TO_DATE,
  type UpdateStatus
} from '~/contract/updates'
import { toast } from '~/toast'

/**
 * The updater's renderer state: one snapshot pushed by Go on `app:update` and read once through
 * `updates:status`. The store is per Pinia instance so each mounted shell (and suite) starts clean.
 */
export const useUpdatesStore = defineStore('updates', () => {
  const status = ref<UpdateStatus | undefined>()
  const savingAutomatic = ref(false)
  /** One update toast per renderer session; Dismiss leaves the status ready and the dot lit. */
  const updateToastShown = ref(false)

  const ready = computed(() => status.value?.state === 'ready')
  const state = computed(() => status.value?.state ?? 'idle')
  const currentVersion = computed(() => status.value?.currentVersion ?? '')
  const updateVersion = computed(() => status.value?.version ?? '')
  const notes = computed(() => status.value?.notes ?? '')
  const error = computed(() => status.value?.error ?? '')
  const automatic = computed(() => status.value?.automatic ?? true)
  const written = computed(() => status.value?.written ?? 0)
  const total = computed(() => status.value?.total ?? 0)

  function setStatus(next: UpdateStatus): void {
    status.value = next
  }

  /** Reads the current snapshot; a failure is not user-facing, the next event may arrive anyway. */
  async function refresh(): Promise<void> {
    try {
      setStatus(await call(() => api().updates.status()))
    } catch {
      // The status read is background state; a manual check reports its own failure.
    }
  }

  async function check(): Promise<void> {
    try {
      await call(() => api().updates.check())
    } catch (failure) {
      reportFailure(failure, 'The update check failed')
    }
  }

  async function apply(): Promise<void> {
    try {
      await call(() => api().updates.apply())
    } catch (failure) {
      reportFailure(failure, 'The update could not be restarted')
    }
  }

  async function setAutomatic(enabled: boolean): Promise<void> {
    if (savingAutomatic.value) {
      return
    }
    savingAutomatic.value = true
    try {
      const saved = await call(() => api().updates.setAutomatic({ automatic: enabled }))
      if (status.value !== undefined) {
        setStatus({ ...status.value, automatic: saved.automatic })
      }
    } catch (failure) {
      reportFailure(failure, 'The update setting could not be saved')
    } finally {
      savingAutomatic.value = false
    }
  }

  return {
    status,
    savingAutomatic,
    updateToastShown,
    ready,
    state,
    currentVersion,
    updateVersion,
    notes,
    error,
    automatic,
    written,
    total,
    setStatus,
    refresh,
    check,
    apply,
    setAutomatic
  }
})

/**
 * The shell's one subscription to the updater: starts when the shell is ready (setup complete), so
 * no update toast or dot appears over the first-run wizard, and turns Go's status snapshots and
 * one-shot notices into the status store and the existing toast surface.
 */
export function useUpdateFeed(shellReady: Ref<boolean> | ComputedRef<boolean>): void {
  const store = useUpdatesStore()
  let stop: (() => void) | undefined
  let started = false

  function announceReady(): void {
    const status = store.status
    if (status === undefined || status.state !== 'ready' || store.updateToastShown) {
      return
    }
    store.updateToastShown = true
    const version = status.version === '' ? '' : `Version ${status.version} `
    toast('Update ready', {
      variant: 'update',
      description: `${version}is ready to install`,
      apply: () => {
        void store.apply()
      }
    })
  }

  function handle(status: UpdateStatus): void {
    store.setStatus(status)
    if (!shellReady.value) {
      return
    }
    if (status.notice === UPDATE_NOTICE_UP_TO_DATE) {
      toast('Duty Tracker is up to date')
    } else if (status.notice === UPDATE_NOTICE_ERROR) {
      toast('The update check failed', {
        variant: 'failure',
        description: status.error === '' ? undefined : status.error
      })
    }
    announceReady()
  }

  function start(): void {
    if (started) {
      return
    }
    started = true
    stop = window.api.updates.on(handle)
    void store.refresh().then(() => {
      if (shellReady.value) {
        announceReady()
      }
    })
  }

  watch(
    shellReady,
    (ready) => {
      if (!ready) {
        return
      }
      if (started) {
        void store.refresh()
      } else {
        start()
      }
    },
    { immediate: true }
  )

  onScopeDispose(() => {
    stop?.()
  })
}
