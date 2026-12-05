import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import type { LegacyImportResult } from '../../src/contract/legacy-export'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { PROFILE } from './support/data'
import {
  SET_UP,
  failure,
  installMockBridge,
  recording,
  success,
  type BridgeHandler
} from './support/mock-bridge'

/**
 * The data screen (#504): the import, which stays reachable after the wizard, and the reset that undoes
 * it. Mounted through `App` so the reset is proved where it matters — the shell hands the window back to
 * the wizard the moment the store answers "due again".
 */
const DOCUMENT = '{"formatVersion":1,"exportedAt":"2026-12-01T16:37"}'

const IMPORTED: LegacyImportResult = {
  exportedAt: '2026-12-01T16:37',
  counts: {
    profile: 1,
    compensationRates: 75,
    onCallPeriods: 3,
    holidays: 2,
    incidents: 5
  },
  holidaysForReview: []
}

const DUE = success({ completed: false, completedAt: null })

type Wrapper = Awaited<ReturnType<typeof mount>>

async function mountDataScreen(
  answers: Parameters<typeof installMockBridge>[0] = {}
): Promise<Wrapper> {
  installMockBridge({ 'setup:status': () => SET_UP, 'profile:get': () => success(PROFILE), ...answers })

  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/settings/data')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

/** A modal's body is teleported out of the page, so it is read from the document. */
function inModal(selector: string): HTMLElement | null {
  return document.body.querySelector(selector)
}

async function chooseFile(wrapper: Wrapper): Promise<void> {
  const input = wrapper.get('[data-test="file"]')

  Object.defineProperty(input.element, 'files', {
    value: [new File([DOCUMENT], 'duty-tracker-export.json', { type: 'application/json' })],
    configurable: true
  })

  await input.trigger('change')
  await flushPromises()
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the data screen', () => {
  it('offers the import and the reset after the first run', async () => {
    const wrapper = await mountDataScreen()
    const text = wrapper.text()

    expect(text).toContain('Import from the Docker version')
    expect(text).toContain('Start over')
    expect(wrapper.find('[data-test="import"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="ask-reset"]').exists()).toBe(true)
    // The wizard is gone: this is the permanent home of the import, not a first-run step.
    expect(wrapper.find('[data-test="path-fresh"]').exists()).toBe(false)
  })

  it('shows what an import brought, from the settings tab', async () => {
    const importer = recording(success(IMPORTED))

    const wrapper = await mountDataScreen({ 'migration:import': importer })

    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    expect(importer).toHaveBeenCalledWith({ document: DOCUMENT })
    expect(wrapper.get('[data-test="counts"]').text()).toContain('On-call periods')
    expect(wrapper.get('[data-test="no-review"]').text()).toContain(
      'Every stored holiday is one the CAO has.'
    )
  })

  it('prints the refusal a store with history gets, in the operation’s words', async () => {
    const wrapper = await mountDataScreen({
      'migration:import': () =>
        failure(
          'IMPORT_STORE_NOT_EMPTY',
          'The app already holds data, so the import is refused: it preserves ids and cannot merge two histories.'
        )
    })

    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="refusal"]').text()).toContain('cannot merge two histories')
    expect(wrapper.find('[data-test="counts"]').exists()).toBe(false)
  })

  it('says so when the chosen file cannot be read, and sends nothing', async () => {
    const importer = recording(success(IMPORTED))

    const wrapper = await mountDataScreen({ 'migration:import': importer })

    const unreadable = new File(['{}'], 'gone.json')
    Object.defineProperty(unreadable, 'text', {
      value: () => Promise.reject(new Error('The file could not be read')),
      configurable: true
    })

    const input = wrapper.get('[data-test="file"]')
    Object.defineProperty(input.element, 'files', {
      value: [unreadable],
      configurable: true
    })

    await input.trigger('change')
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    // The read happens at import time, so a file that vanished is reported where a refusal is.
    expect(importer).not.toHaveBeenCalled()
    expect(wrapper.get('[data-test="refusal"]').text()).toContain('The file could not be read')
  })

  it('keeps the confirmation open, and the app whole, when the reset is refused', async () => {
    const wrapper = await mountDataScreen({
      'setup:reset': () => failure('INTERNAL', 'the store could not be reset')
    })

    await wrapper.get('[data-test="ask-reset"]').trigger('click')
    await flushPromises()

    inModal('[data-test="confirm-reset"]')?.click()
    await flushPromises()

    // Nothing was emptied, so the wizard is not due and the dialog waits for another try.
    expect(wrapper.find('[data-test="path-fresh"]').exists()).toBe(false)
    expect(document.body.textContent).toContain('Delete everything and start over')
    await vi.waitFor(() => expect(document.body.textContent).toContain('The app could not be reset'))
  })

  it('resets the app behind a confirmation and hands the window back to the wizard', async () => {
    // The store's answer changes with the reset, because that is what the shell re-reads: the screen
    // must not be the thing that decides the wizard is due again.
    let due = false

    const reset = vi.fn<BridgeHandler>(() => {
      due = true

      return DUE
    })

    const wrapper = await mountDataScreen({
      'setup:status': () => (due ? DUE : SET_UP),
      'setup:reset': reset
    })

    await wrapper.get('[data-test="ask-reset"]').trigger('click')
    await flushPromises()

    // Nothing is deleted until the confirmation names what goes: there is no undo.
    expect(document.body.textContent).toContain('Reset this app?')
    expect(reset).not.toHaveBeenCalled()

    inModal('[data-test="confirm-reset"]')?.click()
    await flushPromises()

    expect(reset).toHaveBeenCalledOnce()
    await vi.waitFor(() =>
      expect(wrapper.get('[data-test="path-fresh"]').text()).toContain('Start from scratch')
    )

    await vi.waitFor(() => expect(document.body.textContent).toContain('The app was reset'))
  })
})
