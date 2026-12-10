import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import AppMenu from '~/components/AppMenu.vue'
import { appPlugins } from './support/app'

/**
 * AppMenu (#611): the row's own menu. It is the `menu` parts under the wrapper layer — the caller
 * names the choices and what choosing one means, the part owns focus, arrows, `Escape` and dismissal.
 *
 * The popup renders in the top layer, so the items are read from the document rather than from the
 * mounted component's own tree.
 */
const ITEMS = [
  { value: 'open', label: 'Open' },
  { value: 'edit', label: 'Edit…' },
  { value: 'delete', label: 'Delete…', destructive: true }
] as const

function mountMenu() {
  return mount(AppMenu, {
    props: { label: 'Actions for the period from 5 Jan 2026 14:00', items: ITEMS },
    global: { plugins: appPlugins() },
    attachTo: document.body
  })
}

function items(): HTMLElement[] {
  return [...document.body.querySelectorAll<HTMLElement>('[data-slot="menu-item"]')]
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('AppMenu', () => {
  it('is one icon-only control with a name, and opens the caller’s choices', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-slot="menu-trigger"]')

    expect(trigger.attributes('aria-label')).toBe('Actions for the period from 5 Jan 2026 14:00')
    expect(trigger.text()).toBe('')
    expect(items()).toHaveLength(0)

    await trigger.trigger('click')
    await flushPromises()

    expect(items().map((item) => item.textContent?.trim())).toEqual(['Open', 'Edit…', 'Delete…'])
  })

  it('draws an ellipsis trigger and pins it open while its menu stands', async () => {
    const wrapper = mountMenu()
    const trigger = wrapper.get('[data-slot="menu-trigger"]')

    // The `…` is the point: an svg glyph, no chevron suggesting the row itself opens sideways.
    expect(trigger.find('svg').exists()).toBe(true)
    expect(trigger.classes()).toContain('app-menu__trigger')
    expect(trigger.classes()).not.toContain('app-menu__trigger--open')

    await trigger.trigger('click')
    await flushPromises()

    // Pinned open, the trigger stays drawn after the pointer leaves the row for the popup below
    // it — the journey that used to fade the whole menu out from under the pointer.
    expect(trigger.classes()).toContain('app-menu__trigger--open')

    // The popup is exempt from the display's row-hover fade: it is a `menu-content` part, and
    // `app.css` scopes the fade away from it, so it never carries the trigger's class.
    const content = document.body.querySelector('[data-slot="menu-content"]')
    expect(content).not.toBeNull()
    expect(content?.classList.contains('app-menu__trigger')).toBe(false)
  })

  it('reports the chosen value rather than acting on it', async () => {
    const wrapper = mountMenu()

    await wrapper.get('[data-slot="menu-trigger"]').trigger('click')
    await flushPromises()

    items().find((item) => item.textContent?.trim() === 'Edit…')?.click()
    await flushPromises()

    expect(wrapper.emitted('action')).toEqual([['edit']])
  })
})
