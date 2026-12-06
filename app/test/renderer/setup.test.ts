import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import type { LegacyImportResult } from '../../src/contract/legacy-export'
import { MIGRATION_GUIDE_URL } from '../../src/contract/links'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { HISTORY_PAGE, NOW, PROFILE } from './support/data'
import {
  SET_UP,
  failure,
  installMockBridge,
  recording,
  success,
  type BridgeHandler
} from './support/mock-bridge'

/**
 * The first run (#504), mounted through `App` because the whole of it is the shell's decision: the
 * wizard appears instead of the home screen, and each of its three ways out — fresh setup, import,
 * skip — ends with `setup:complete` and the app in place of the wizard.
 */

/** A store the migrations just seeded: nothing recorded, nothing the user wrote. */
const DUE = success({ completed: false, completedAt: null })

const STAMP = '2026-01-05T14:00'

const RECORDED = success({ completed: true, completedAt: STAMP })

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
  holidaysForReview: [
    {
      onCallPeriodId: 3,
      date: '2026-04-03',
      name: 'Good Friday',
      reason: 'GOOD_FRIDAY'
    }
  ]
}

/** The screens behind the gate: what the home screen reads once the app, not the wizard, is shown. */
const APP_READS = {
  'clock:now': () => success(NOW),
  'onCallPeriods:list': () => success(HISTORY_PAGE)
}

type Wrapper = Awaited<ReturnType<typeof mount>>

/**
 * A store whose answer changes with the writes the wizard makes, the way the real one does: the record
 * is what the shell re-reads when a write settles, so a stub that keeps answering "due" would pass a
 * screen that closed the wizard on its own say-so. An import writes history and no record, so it makes
 * the store count as set up with `completedAt` still null — the status the imported rows produce.
 */
function storeAnswers() {
  const state = { completed: false, populated: false }

  return {
    status: () => {
      if (state.completed) return RECORDED

      return state.populated ? success({ completed: true, completedAt: null }) : DUE
    },
    complete: () => {
      state.completed = true

      return RECORDED
    },
    populate: () => {
      state.populated = true
    }
  }
}

async function mountApp(): Promise<Wrapper> {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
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

async function submit(wrapper: Wrapper): Promise<void> {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the first run', () => {
  it('shows the wizard instead of the home screen while setup is due', async () => {
    installMockBridge({ 'setup:status': () => DUE, ...APP_READS })

    const wrapper = await mountApp()

    expect(wrapper.text()).toContain('Welcome to Duty Tracker')
    expect(wrapper.get('[data-test="path-fresh"]').text()).toContain('Start from scratch')
    expect(wrapper.get('[data-test="path-import"]').text()).toContain(
      'Import from the Docker version'
    )
    // No navigation into an app that is not set up yet, and no empty home screen under it.
    expect(wrapper.find('header').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('No on-call period yet')
  })

  it('shows the app when the store says setup is already behind it', async () => {
    installMockBridge({ 'setup:status': () => SET_UP, ...APP_READS })

    const wrapper = await mountApp()

    expect(wrapper.get('header').text()).toContain('Duty Tracker')
    expect(wrapper.find('[data-testid="current-period"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="path-fresh"]').exists()).toBe(false)
  })

  it('records the setup with the shipped defaults when it is skipped', async () => {
    const store = storeAnswers()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge({ 'setup:status': store.status, 'setup:complete': complete, ...APP_READS })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="skip"]').trigger('click')
    await flushPromises()

    // The seed is already a working default: the three base rates, the 72 allowance rows and
    // Mon–Fri 09:00–17:00. Skipping writes the record and nothing else.
    expect(complete).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-test="path-fresh"]').exists()).toBe(false)
    expect(wrapper.get('header').text()).toContain('Duty Tracker')
  })

  it('sends the rate and the working days, then records the setup', async () => {
    const store = storeAnswers()
    const update = recording(success(PROFILE))
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': complete,
      'profile:get': () => success(PROFILE),
      'profile:update': update,
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-fresh"]').trigger('click')
    await flushPromises()

    // The days start as the stored ones, and only the rate is asked for.
    expect(wrapper.get('[data-test="day-MONDAY"]').attributes('aria-pressed')).toBe('true')

    await wrapper.get('[data-test="day-WEDNESDAY"]').trigger('click')
    await wrapper.get('[data-test="hourly-rate"]').setValue('42.5')
    await submit(wrapper)

    // The rate and the days are the answers; the window travels unchanged because `profile:update`
    // refuses a payload without it (the merge comes after the rules). The standby percentages and the
    // feed URL are the seed's, and the operation keeps them because the request omits them. The rate
    // goes as typed — the domain rounds it to the column's scale — which is what `/settings/profile`
    // sends too.
    expect(update).toHaveBeenCalledWith({
      workingDays: ['MONDAY', 'TUESDAY', 'THURSDAY', 'FRIDAY'],
      workStartTime: PROFILE.workStartTime,
      workEndTime: PROFILE.workEndTime,
      hourlyRate: '42.5'
    })
    expect(complete).toHaveBeenCalledOnce()
    expect(wrapper.get('header').text()).toContain('Duty Tracker')
  })

  it('stays on the wizard when the setup could not be recorded', async () => {
    const store = storeAnswers()

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': () => failure('INTERNAL', 'the store could not be written'),
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="skip"]').trigger('click')
    await flushPromises()

    // A record that did not land must not show the app: the store still says the first run is due, and
    // the toast is the only thing that can explain a window that stayed put.
    expect(wrapper.find('[data-test="path-fresh"]').exists()).toBe(true)
    expect(wrapper.find('header').exists()).toBe(false)
  })

  it('does not finish the setup when the profile write is refused', async () => {
    // The write is the whole point of the step: a refusal that was toasted and swallowed must not read
    // as a saved profile, or the wizard would record a setup that never happened.
    const store = storeAnswers()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': complete,
      'profile:get': () => success(PROFILE),
      'profile:update': () => failure('INTERNAL', 'the profile could not be written'),
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-fresh"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-test="hourly-rate"]').setValue('42.50')
    await submit(wrapper)
    await flushPromises()

    expect(complete).not.toHaveBeenCalled()
    expect(wrapper.find('[data-test="hourly-rate"]').exists()).toBe(true)
    expect(wrapper.find('header').exists()).toBe(false)
  })

  it('asks for the rate before it writes anything', async () => {
    const store = storeAnswers()
    const update = recording(success(PROFILE))

    installMockBridge({
      'setup:status': store.status,
      'profile:get': () => success(PROFILE),
      'profile:update': update,
      'setup:complete': vi.fn<BridgeHandler>(store.complete),
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-fresh"]').trigger('click')
    await flushPromises()
    await submit(wrapper)

    expect(update).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Enter your hourly rate, such as 42.50.')
  })

  it('shows what an import brought, and stays up until the summary has been read', async () => {
    const store = storeAnswers()
    const importer = vi.fn<BridgeHandler>(() => {
      store.populate()

      return success(IMPORTED)
    })
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': complete,
      'migration:import': importer,
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-import"]').trigger('click')
    await flushPromises()
    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    // The file's text is the payload: the renderer has no path and no filesystem.
    expect(importer).toHaveBeenCalledWith({ document: DOCUMENT })
    expect(wrapper.get('[data-test="counts"]').text()).toContain('75')
    expect(wrapper.get('[data-test="counts"]').text()).toContain('On-call periods')
    expect(wrapper.get('[data-test="review"]').text()).toContain('Good Friday')
    expect(wrapper.get('[data-test="review"]').text()).toContain('Good Friday is not a CAO holiday')

    // The import made the store count as set up, but the wizard stays anyway: the summary is the point
    // of the step, and the record is written when the person presses Continue.
    expect(complete).not.toHaveBeenCalled()
    expect(wrapper.find('header').exists()).toBe(false)

    await wrapper.get('[data-test="finish-import"]').trigger('click')
    await flushPromises()

    expect(complete).toHaveBeenCalledOnce()
    expect(wrapper.get('header').text()).toContain('Duty Tracker')
  })

  it('says where the export comes from, and links the guide, on the import step', async () => {
    // The import needs a file the person may not have yet, so the step that asks for it is the one
    // that must point at the instructions: a wizard that only says "choose a file" strands anyone
    // who arrived from the Docker version without exporting first.
    installMockBridge({ 'setup:status': () => DUE, ...APP_READS })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-import"]').trigger('click')
    await flushPromises()

    const guide = wrapper.get('[data-test="migration-guide"]')

    expect(guide.attributes('href')).toBe(MIGRATION_GUIDE_URL)
    // `target` keeps the link out of the window: hardening sends what a popup would open to the
    // browser, and `noreferrer` stops the page learning where the app is.
    expect(guide.attributes('target')).toBe('_blank')
    expect(guide.attributes('rel')).toContain('noreferrer')
    expect(guide.text()).toContain('migration guide')
  })

  it('keeps the import summary up when its completion is refused, and offers Continue again', async () => {
    // The record is the wizard's own close: a refusal must leave the summary where it is, so the same
    // button retries rather than showing an app whose first run was never recorded.
    const store = storeAnswers()
    const importer = recording(success(IMPORTED))
    const complete = vi
      .fn<BridgeHandler>()
      .mockImplementationOnce(() => failure('INTERNAL', 'the store could not be written'))
      .mockImplementation(store.complete)

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': complete,
      'migration:import': importer,
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-import"]').trigger('click')
    await flushPromises()
    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    await wrapper.get('[data-test="finish-import"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="counts"]').text()).toContain('75')
    expect(wrapper.find('header').exists()).toBe(false)

    await wrapper.get('[data-test="finish-import"]').trigger('click')
    await flushPromises()

    expect(complete).toHaveBeenCalledTimes(2)
    expect(wrapper.get('header').text()).toContain('Duty Tracker')
  })

  it('leaves the wizard on its two paths when the import is refused, and says why', async () => {
    const store = storeAnswers()
    const complete = vi.fn<BridgeHandler>(store.complete)

    installMockBridge({
      'setup:status': store.status,
      'setup:complete': complete,
      'migration:import': () =>
        failure('IMPORT_INVALID_DOCUMENT', 'holiday 2 names a period that is not in the file', [
          { field: 'holidays.1.onCallPeriodId', message: 'No period with that id' }
        ]),
      ...APP_READS
    })

    const wrapper = await mountApp()

    await wrapper.get('[data-test="choose-import"]').trigger('click')
    await flushPromises()
    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="refusal"]').text()).toContain(
      'holiday 2 names a period that is not in the file'
    )
    // Nothing was recorded and nothing is populated: the fresh path is still there.
    expect(complete).not.toHaveBeenCalled()

    await wrapper.get('[data-test="back"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="path-fresh"]').text()).toContain('Start from scratch')
  })

  it('says so, and offers the read again, when the status cannot be read', async () => {
    installMockBridge({
      'setup:status': () => failure('INTERNAL', 'the store could not be read'),
      ...APP_READS
    })

    const wrapper = await mountApp()

    expect(wrapper.get('[data-test="setup-error"]').text()).toContain(
      'the store could not be read'
    )
    expect(wrapper.text()).toContain('Try again')
  })
})
