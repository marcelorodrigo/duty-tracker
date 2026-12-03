import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LegacyImportResult } from '../../src/contract/legacy-export'
import type { OperationName } from '../../src/contract/operations'
import type { Result } from '../../src/contract/result'
import MigrationDebugPage from '~/pages/MigrationDebugPage.vue'
import { installOperationsBridge } from './support/bridge'

interface Call {
  readonly channel: OperationName
  readonly payload: unknown
}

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

async function mountPage(
  answer: (channel: OperationName) => Result<unknown> = (channel) =>
    channel === 'migration:export'
      ? { ok: true, data: { document: DOCUMENT } }
      : { ok: true, data: IMPORTED }
): Promise<{ calls: Call[]; wrapper: Awaited<ReturnType<typeof mount>> }> {
  const calls: Call[] = []

  installOperationsBridge(async (channel, payload) => {
    calls.push({ channel, payload })

    return answer(channel)
  })

  const wrapper = mount(MigrationDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

async function chooseFile(wrapper: Awaited<ReturnType<typeof mount>>): Promise<void> {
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
})

describe('MigrationDebugPage', () => {
  it('sends the chosen file’s text and renders what arrived', async () => {
    const { calls, wrapper } = await mountPage()

    expect(wrapper.get('[data-test="file-name"]').text()).toBe('No file chosen')

    await chooseFile(wrapper)

    expect(wrapper.get('[data-test="file-name"]').text()).toBe('duty-tracker-export.json')

    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    expect(calls).toEqual([{ channel: 'migration:import', payload: { document: DOCUMENT } }])
    expect(wrapper.get('[data-test="counts"]').text()).toContain('75')
    expect(wrapper.get('[data-test="review"]').text()).toContain('Good Friday')
    expect(wrapper.get('[data-test="review"]').text()).toContain('GOOD_FRIDAY')
  })

  it('shows the exported document so it can be compared with the file', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('[data-test="export"]').trigger('click')
    await flushPromises()

    expect(calls).toEqual([{ channel: 'migration:export', payload: undefined }])

    const textarea = wrapper.get('[data-test="document"]').element as HTMLTextAreaElement

    expect(textarea.value).toBe(DOCUMENT)
  })

  it('renders the refusal envelope rather than counts when the import fails', async () => {
    const { wrapper } = await mountPage(() => ({
      ok: false,
      error: {
        code: 'IMPORT_STORE_NOT_EMPTY',
        message: 'This app already contains data, and the import only writes into an empty store.'
      }
    }))

    await chooseFile(wrapper)
    await wrapper.get('[data-test="import"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-test="answer"]').text()).toContain('IMPORT_STORE_NOT_EMPTY')
    expect(wrapper.find('[data-test="counts"]').exists()).toBe(false)
  })

  it('cannot import before a file is chosen', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.get('[data-test="import"]').attributes('disabled')).toBeDefined()
  })
})
