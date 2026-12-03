import ui from '@nuxt/ui/vue-plugin'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { OperationName } from '../../src/contract/operations'
import ProfileDebugPage from '@/pages/ProfileDebugPage.vue'
import { installOperationsBridge, SEEDED_PROFILE } from './support/bridge'

interface Call {
  readonly channel: OperationName
  readonly payload: unknown
}

/** Mounts the page with a bridge that records what the page asked for and answers a profile. */
async function mountPage(): Promise<{ calls: Call[]; wrapper: Awaited<ReturnType<typeof mount>> }> {
  const calls: Call[] = []

  installOperationsBridge(async (channel, payload) => {
    calls.push({ channel, payload })

    // `profile:delete` declares no output, so its envelope carries no data; answering a profile
    // here would let the page render a shape the real boundary refuses.
    return channel === 'profile:delete'
      ? { ok: true, data: undefined }
      : { ok: true, data: SEEDED_PROFILE }
  })

  const wrapper = mount(ProfileDebugPage, { global: { plugins: [ui] } })

  await flushPromises()

  return { calls, wrapper }
}

function button(wrapper: Awaited<ReturnType<typeof mount>>, label: string) {
  return wrapper.findAll('button').find((candidate) => candidate.text() === label)
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ProfileDebugPage', () => {
  it('sends the form as the create payload and shows the envelope it got back', async () => {
    const { calls, wrapper } = await mountPage()

    await wrapper.get('#working-days').setValue('monday, friday')
    await button(wrapper, 'Create')?.trigger('click')
    await flushPromises()

    expect(calls).toEqual([
      {
        channel: 'profile:create',
        payload: {
          workingDays: ['MONDAY', 'FRIDAY'],
          workStartTime: '09:00:00',
          workEndTime: '17:00:00',
          hourlyRate: '42.50',
          standbyWeekdaySaturdayPercentage: '0.07500',
          standbyWeekdaySundayHolidayPercentage: '0.09000',
          calendarFeedUrl: ''
        }
      }
    ])
    expect(wrapper.get('[data-test="answer"]').text()).toContain('"ok": true')
  })

  it('drives read, update and delete over the same form', async () => {
    const { calls, wrapper } = await mountPage()

    await button(wrapper, 'Read')?.trigger('click')
    await button(wrapper, 'Update')?.trigger('click')
    await button(wrapper, 'Delete')?.trigger('click')
    await flushPromises()

    expect(calls.map(({ channel }) => channel)).toEqual([
      'profile:get',
      'profile:update',
      'profile:delete'
    ])

    // The blank feed input reaches the operation as a blank string, which is the value that clears
    // the stored URL; `null` would mean "leave it alone".
    expect(calls.find(({ channel }) => channel === 'profile:update')?.payload).toMatchObject({
      calendarFeedUrl: ''
    })

    // Delete answers `{ ok: true, data: undefined }`, which the page renders as the envelope without
    // a profile: a page that showed the deleted row would be showing what the boundary refuses.
    const answer = JSON.parse(wrapper.get('[data-test="answer"]').text()) as { ok: boolean }

    expect(answer).toEqual({ ok: true })
  })
})
