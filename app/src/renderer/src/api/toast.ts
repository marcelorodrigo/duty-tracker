import { isApiError, messageForError } from './errors'

/** The slice of Nuxt UI's toast service this module needs, so the mapping is testable without a UI. */
export interface ToastSink {
  add(input: {
    title: string
    description?: string
    color: 'error' | 'success'
    icon: string
  }): unknown
}

/**
 * Reports a failed mutation, in one place and in one of two ways: a failure that names fields
 * belongs to the form that sent the payload (it carries `details`, keyed by field, so the screen
 * marks the input or row), and everything else is a toast. A mutation that calls this in `onError`
 * therefore needs no per-screen error rendering.
 */
export function reportFailure(toast: ToastSink, error: unknown, title: string): void {
  if (isApiError(error) && error.details.length > 0) {
    return
  }

  toast.add({
    title,
    description: messageForError(error),
    color: 'error',
    icon: 'i-lucide-x'
  })
}

/** A write that landed: the confirmation every mutation's `onSuccess` shows. */
export function reportSuccess(toast: ToastSink, title: string): void {
  toast.add({
    title,
    color: 'success',
    icon: 'i-lucide-check'
  })
}
