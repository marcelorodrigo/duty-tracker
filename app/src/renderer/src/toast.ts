import { createToaster as createQueue, type Toaster as ToastQueue } from '@ui-sdk/vue/toast'

/** The app has two toasts, not five: a write that failed, and a write whose result left the screen. */
export type ToastVariant = 'failure' | 'success'

export interface ToastOptions {
  description?: string
  variant?: ToastVariant
}

/**
 * `toast(message, options)` works outside a component. `queue` is the region's half of the pair:
 * `ToastRegion` renders it, and `createToaster()` gives a suite its own queue so tests do not share
 * the window's.
 */
export type Toaster = ((message: string, options?: ToastOptions) => string) & {
  readonly queue: ToastQueue<string>
  dismiss(id?: string): void
}

/** A success leaves on its own; the state vocabulary gives it four seconds and no action. */
export const SUCCESS_DURATION = 4000

/** One failure per surface: this id makes a second failure replace the first instead of stacking. */
export const FAILURE_ID = 'failure'

export function createToaster(): Toaster {
  const queue = createQueue<string>()

  function toast(message: string, options: ToastOptions = {}): string {
    if ((options.variant ?? 'success') === 'failure') {
      return queue(message, {
        id: FAILURE_ID,
        description: options.description,
        type: 'error',
        duration: Infinity,
        cancel: { label: 'Dismiss' }
      })
    }

    return queue(message, {
      description: options.description,
      type: 'success',
      duration: SUCCESS_DURATION
    })
  }

  return Object.assign(toast, {
    queue,
    dismiss: (id?: string): void => queue.dismiss(id)
  })
}

/** The window's one surface. A test that needs a clean queue calls `createToaster()` instead. */
export const toast = createToaster()
