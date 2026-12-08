import { supportsTopLayer } from '@ui-sdk/core'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/vue/popover'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'

/**
 * The one proof `test/renderer/support/environment.ts` is for: a `@ui-sdk/vue` popup part mounts in
 * happy-dom, on the path a real Chromium takes. The library places its content in the top layer with
 * the native Popover API and does not shim it, so without the setup file the capability check
 * answers `false` and every popup part falls back to a path the window never runs. The native
 * behaviour itself — the focus trap, the inert background, Escape, the backdrop, focus return — is
 * not asserted here: it needs a real Chromium and moves to `e2e/` with the rewrite.
 */
describe('a ui-sdk popup in the renderer test DOM', () => {
  it('takes the top layer path and opens its content when the trigger is pressed', async () => {
    expect(supportsTopLayer()).toBe(true)

    const wrapper = mount(Popover, {
      attachTo: document.body,
      slots: {
        default: () => [
          h(PopoverTrigger, null, () => 'Details'),
          h(PopoverContent, null, () => [h(PopoverTitle, null, () => 'Project details')])
        ]
      }
    })

    expect(document.querySelector('[popover]')).toBeNull()

    await wrapper.get('button').trigger('click')
    await flushPromises()

    expect(document.querySelector('[popover]')?.textContent).toContain('Project details')

    wrapper.unmount()
  })
})
