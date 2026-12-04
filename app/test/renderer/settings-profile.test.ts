import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '~/App.vue'
import type { EngineerProfile } from '../../src/contract/profile'
import { appRoutes } from '~/router'
import { appPlugins } from './support/app'
import { PROFILE } from './support/data'
import { SET_UP, failure, installMockBridge, recording, success } from './support/mock-bridge'

/**
 * The profile settings screen (#503), mounted through `App` so it renders in the shell a person sees
 * — the toaster that confirms a save included.
 */
async function mountProfileScreen(
  answers: Parameters<typeof installMockBridge>[0] = {}
): Promise<Awaited<ReturnType<typeof mount>>> {
  installMockBridge({ 'setup:status': () => SET_UP, 'profile:get': () => success(PROFILE), ...answers })

  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push('/settings/profile')
  await router.isReady()

  const wrapper = mount(App, {
    global: { plugins: appPlugins([router]) },
    attachTo: document.body
  })

  await flushPromises()

  return wrapper
}

function field(wrapper: Awaited<ReturnType<typeof mount>>, id: string) {
  return wrapper.get(`#${id}`)
}

/** A modal's body is teleported out of the page, so it is read from the document. */
function inModal(selector: string): HTMLElement | null {
  return document.body.querySelector(selector)
}

async function submit(wrapper: Awaited<ReturnType<typeof mount>>): Promise<void> {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the profile settings screen', () => {
  it('renders the stored profile into the form', async () => {
    const wrapper = await mountProfileScreen()

    expect(wrapper.text()).toContain('Working days')
    expect(wrapper.text()).toContain('Standby hours compensation')
    expect(wrapper.text()).toContain('Integrations')

    // The time input edits minutes; the stored seconds are not shown and not lost (see below).
    expect((field(wrapper, 'work-start-time').element as HTMLInputElement).value).toBe('09:00')
    expect((field(wrapper, 'work-end-time').element as HTMLInputElement).value).toBe('17:00')
    expect((field(wrapper, 'hourly-rate').element as HTMLInputElement).value).toBe('1.00')
    expect((field(wrapper, 'standby-weekday-saturday').element as HTMLInputElement).value).toBe(
      '0.06700'
    )
    expect((field(wrapper, 'calendar-feed-url').element as HTMLInputElement).value).toBe('')

    for (const day of ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']) {
      expect(wrapper.get(`[data-test="day-${day}"]`).attributes('aria-pressed')).toBe('true')
    }

    expect(wrapper.get('[data-test="day-SATURDAY"]').attributes('aria-pressed')).toBe('false')
  })

  it('sends every field on save, in calendar order, and confirms it landed', async () => {
    const update = recording(success(PROFILE))
    const wrapper = await mountProfileScreen({ 'profile:update': update })

    await wrapper.get('[data-test="day-WEDNESDAY"]').trigger('click')
    await wrapper.get('[data-test="day-SATURDAY"]').trigger('click')
    await field(wrapper, 'hourly-rate').setValue('42.50')
    await field(wrapper, 'standby-weekday-saturday').setValue('0.075')
    await field(wrapper, 'standby-sunday-holiday').setValue('0.09')
    await field(wrapper, 'calendar-feed-url').setValue('https://app.incident.io/feed.ics')
    await submit(wrapper)

    expect(update).toHaveBeenCalledWith({
      workingDays: ['MONDAY', 'TUESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
      workStartTime: '09:00:00',
      workEndTime: '17:00:00',
      hourlyRate: '42.50',
      standbyWeekdaySaturdayPercentage: '0.075',
      standbyWeekdaySundayHolidayPercentage: '0.09',
      calendarFeedUrl: 'https://app.incident.io/feed.ics'
    })

    // The confirmation is the mutation's toast, rendered by the shell's toaster. Its body is a
    // lazily loaded component, so it arrives a tick after the save settles.
    await vi.waitFor(() => expect(document.body.textContent).toContain('Profile saved'))
  })

  it('keeps the stored seconds of a window the form did not touch', async () => {
    const profile: EngineerProfile = { ...PROFILE, workStartTime: '09:00:05' }
    const update = recording(success(profile))
    const wrapper = await mountProfileScreen({
      'profile:get': () => success(profile),
      'profile:update': update
    })

    await submit(wrapper)

    // The input edits minutes, so a form that always wrote `HH:MM:00` would round an imported
    // profile's window by opening and saving the screen.
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ workStartTime: '09:00:05', workEndTime: '17:00:00' })
    )
  })

  it('keeps the seconds a save stored, not the ones the form started with', async () => {
    const profile: EngineerProfile = { ...PROFILE, workStartTime: '09:00:05' }
    const update = recording(success(profile))
    const wrapper = await mountProfileScreen({
      'profile:get': () => success(profile),
      'profile:update': update
    })

    await field(wrapper, 'work-start-time').setValue('10:00')
    await submit(wrapper)
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ workStartTime: '10:00:00' })
    )

    // Back to a window whose minute the form has now stored itself: the seconds are the ones the
    // save above wrote, not the ones the form was mounted with.
    await field(wrapper, 'work-start-time').setValue('09:00')
    await submit(wrapper)
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({ workStartTime: '09:00:00' })
    )
  })

  it('refuses a blank time and a value that is not a number without sending anything', async () => {
    const update = recording(success(PROFILE))
    const wrapper = await mountProfileScreen({ 'profile:update': update })

    await field(wrapper, 'work-start-time').setValue('')
    await field(wrapper, 'hourly-rate').setValue('forty')
    await submit(wrapper)

    expect(wrapper.text()).toContain('Choose the start time.')
    expect(wrapper.text()).toContain('Enter a number, such as 42.50.')
    expect(update).not.toHaveBeenCalled()
  })

  it('shows a refusal the operation named on the input it named', async () => {
    const wrapper = await mountProfileScreen({
      'profile:update': () =>
        failure('INVALID_PROFILE', 'workEndTime must be after workStartTime', [
          { field: 'workEndTime', message: 'workEndTime must be after workStartTime' }
        ])
    })

    await field(wrapper, 'work-start-time').setValue('18:00')
    await field(wrapper, 'work-end-time').setValue('09:00')
    await submit(wrapper)

    expect(wrapper.text()).toContain('workEndTime must be after workStartTime')
    // A failure that names a field belongs to the form, not to a toast.
    expect(document.body.textContent).not.toContain('Failed to save profile')
  })

  it('asks before saving an hourly rate above 200, and saves it once confirmed', async () => {
    const update = recording(success(PROFILE))
    const wrapper = await mountProfileScreen({ 'profile:update': update })

    await field(wrapper, 'hourly-rate').setValue('250.00')
    await submit(wrapper)

    expect(update).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain('High hourly rate')

    inModal('[data-test="confirm-high-rate"]')?.click()
    await flushPromises()

    expect(update).toHaveBeenCalledWith(expect.objectContaining({ hourlyRate: '250.00' }))
  })

  it('sends a blank feed URL, which is the value that clears the stored one', async () => {
    const profile: EngineerProfile = {
      ...PROFILE,
      calendarFeedUrl: 'https://app.incident.io/old.ics'
    }
    const update = recording(success(profile))
    const wrapper = await mountProfileScreen({
      'profile:get': () => success(profile),
      'profile:update': update
    })

    await field(wrapper, 'calendar-feed-url').setValue('')
    await submit(wrapper)

    expect(update).toHaveBeenCalledWith(expect.objectContaining({ calendarFeedUrl: '' }))
  })
})
