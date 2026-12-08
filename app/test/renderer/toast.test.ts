import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ToastRegion from '~/components/ToastRegion.vue'
import { createToaster, SUCCESS_DURATION, toast as windowToast, type Toaster } from '~/toast'

/**
 * The toaster's contract (#605): two lifetimes, one per surface. A failure waits for the reader
 * behind a `Dismiss`; a second failure replaces it rather than stacking. A success is a label with
 * no action that leaves after four seconds. `toast()` is callable before anything mounts, which is
 * the whole point of a queue that a region later renders.
 *
 * Each suite gets its own `createToaster()`: the window's queue is shared, and a test that used it
 * would race every other one.
 */
let wrapper: ReturnType<typeof mount> | undefined
let toaster: Toaster | undefined

function render(instance: Toaster) {
  wrapper = mount(ToastRegion, { attachTo: document.body, props: { toaster: instance } })
}

function shown(): string {
  return document.querySelector('[data-slot="toast-region"]')?.textContent ?? ''
}

function dismissButtons(): HTMLButtonElement[] {
  return [...document.querySelectorAll<HTMLButtonElement>('button')].filter(
    (button) => button.textContent?.trim() === 'Dismiss'
  )
}

afterEach(() => {
  wrapper?.unmount()
  toaster?.dismiss()
  windowToast.dismiss()
  wrapper = undefined
  toaster = undefined
  document.body.innerHTML = ''
  vi.useRealTimers()
})

describe('the toaster', () => {
  it('renders a toast called before its region mounts', async () => {
    windowToast('Incident deleted')

    wrapper = mount(ToastRegion, { attachTo: document.body })
    await flushPromises()

    expect(shown()).toContain('Incident deleted')
  })

  it('replaces a persistent failure rather than stacking a second one', async () => {
    toaster = createToaster()
    toaster('Incident was not saved', { variant: 'failure', description: 'The row was reverted' })
    toaster('Period was not saved', { variant: 'failure', description: 'The period is unchanged' })

    render(toaster)
    await flushPromises()

    expect(shown()).toContain('Period was not saved')
    expect(shown()).not.toContain('Incident was not saved')
    expect(dismissButtons()).toHaveLength(1)
  })

  it('keeps a failure until the reader dismisses it', async () => {
    vi.useFakeTimers()
    toaster = createToaster()
    toaster('Incident was not saved', { variant: 'failure' })

    render(toaster)
    await flushPromises()
    await vi.advanceTimersByTimeAsync(SUCCESS_DURATION * 10)
    await flushPromises()

    expect(shown()).toContain('Incident was not saved')

    dismissButtons()[0]?.click()
    await flushPromises()

    expect(shown()).not.toContain('Incident was not saved')
  })

  it('dismisses a success on its own after four seconds, with no action', async () => {
    vi.useFakeTimers()
    toaster = createToaster()
    toaster('Incident deleted')

    render(toaster)
    await flushPromises()

    expect(shown()).toContain('Incident deleted')
    expect(dismissButtons()).toHaveLength(0)

    await vi.advanceTimersByTimeAsync(SUCCESS_DURATION - 1)
    await flushPromises()
    expect(shown()).toContain('Incident deleted')

    await vi.advanceTimersByTimeAsync(1)
    await flushPromises()
    expect(shown()).not.toContain('Incident deleted')
  })
})
