import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PROFILE, RATE_PAGE } from './support/data'
import { SET_UP, installMockBridge, success } from './support/mock-bridge'

/**
 * Settings (#612): one destination with four panes under a segment control, not a second sidebar.
 * The control pushes a child route and the route decides the checked choice, so a deep link, a
 * reload and a click all land on the same pane.
 */
const PANES = [
  { label: 'Profile', route: 'settings-profile', path: '/settings/profile', text: 'Appearance' },
  { label: 'Allowance', route: 'settings-allowance', path: '/settings/allowance', text: 'Time slot' },
  { label: 'Calendar feed', route: 'settings-feed', path: '/settings/feed', text: 'Incident.io calendar feed URL' },
  { label: 'Data', route: 'settings-data', path: '/settings/data', text: 'Start over' }
] as const

async function mountAt(path = '/settings/profile') {
  installMockBridge({
    'setup:status': () => SET_UP,
    'profile:get': () => success(PROFILE),
    'theme:get': () => success({ preference: 'system' }),
    'compensationRates:list': () => success(RATE_PAGE),
    'update:status': () => success({ version: '1.3.0', staged: null }),
    'clock:now': () => success(NOW),
    'onCallPeriods:list': () => success(HISTORY_PAGE)
  })

  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(path)
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return { wrapper, router }
}

/** The segment control's checked choice, read from the radio the part renders. */
function panes(wrapper: Awaited<ReturnType<typeof mount>>) {
  return wrapper.get('[data-test="settings-panes"]')
}

function checkedLabel(wrapper: Awaited<ReturnType<typeof mount>>): string | undefined {
  return panes(wrapper)
    .findAll('[data-slot="segmented-control-item"]')
    .find((item) => item.attributes('aria-checked') === 'true')
    ?.text()
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('Settings', () => {
  it('is one destination titled Settings, with the four panes as its only navigation', async () => {
    const { wrapper } = await mountAt()

    expect(wrapper.get('.app-page__title').text()).toBe('Settings')
    // One control, four choices, and no second sidebar beside the source list.
    expect(panes(wrapper).attributes('aria-label')).toBe('Settings')
    expect(
      panes(wrapper).findAll('[data-slot="segmented-control-item"]').map((item) => item.text())
    ).toEqual(PANES.map((pane) => pane.label))
    // One nav in the sidebar, the source list; the panes add none beside it.
    expect(wrapper.findAll('.app-shell__sidebar nav')).toHaveLength(1)
    // The pane's own heading is gone: the destination owns the title.
    expect(wrapper.findAll('h1')).toHaveLength(1)
  })

  it.each(PANES)('shows the $label pane on $path', async ({ path, text }) => {
    const { wrapper, router } = await mountAt(path)

    expect(router.currentRoute.value.path).toBe(path)
    expect(wrapper.text()).toContain(text)
    expect(wrapper.findAll('h1').map((heading) => heading.text())).toEqual(['Settings'])
  })

  it.each(PANES)('moves to the $label pane when its choice is pressed', async ({ label, route }) => {
    const { wrapper, router } = await mountAt()

    const choice = panes(wrapper)
      .findAll('[data-slot="segmented-control-item"]')
      .find((item) => item.text() === label)

    expect(choice).toBeDefined()
    await choice?.trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe(route)
    expect(checkedLabel(wrapper)).toBe(label)
  })

  it('checks the choice its address names, so a reload lands where it was', async () => {
    const { wrapper } = await mountAt('/settings/data')

    expect(checkedLabel(wrapper)).toBe('Data')
  })

  it('is a segment control and not a row of links', async () => {
    const { wrapper } = await mountAt()
    const control = panes(wrapper)

    expect(control.attributes('role')).toBe('radiogroup')
    expect(control.findAll('a')).toHaveLength(0)
  })

  // The source-level half of "the panes consume `App*` only" is `test/main/renderer-panes.test.ts`:
  // the renderer's own suites may not import Node, so reading a `.vue` file is the main project's.
})
