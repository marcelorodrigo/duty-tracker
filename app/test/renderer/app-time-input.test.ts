import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AppTimeInput from '~/components/AppTimeInput.vue'
import { appPlugins } from './support/app'

/**
 * AppTimeInput's contract: the app's one time entrance, at minute granularity on a 24-hour
 * clock, writing the stored `HH:MM` text. Every surface that asks for a time — the period and
 * incident fields' time half, Settings' working hours and allowance slots — enters it through
 * this wrapper, so the locale and clock are decided here and nowhere else.
 *
 * The model is text: an empty string is no time yet, never a midnight invented for it.
 */
function render(props: Record<string, unknown> = {}) {
  return mount(AppTimeInput, {
    props: { modelValue: '09:30', ...props },
    global: { plugins: appPlugins() }
  })
}

function root(wrapper: ReturnType<typeof render>) {
  return wrapper.find('[data-slot="time-input"]')
}

function segments(wrapper: ReturnType<typeof render>) {
  return root(wrapper)
    .findAll('[data-type]')
    .map((segment) => segment.attributes('data-type'))
    .filter((type) => type !== 'literal')
}

describe('AppTimeInput', () => {
  it('shows the time on a 24-hour clock at minute granularity', () => {
    const wrapper = render()

    expect(segments(wrapper)).toEqual(['hour', 'minute'])
    expect(root(wrapper).find('[data-type="dayPeriod"]').exists()).toBe(false)
    expect(root(wrapper).find('[data-type="hour"]').attributes('aria-valuetext')).toBe('09')
    expect(root(wrapper).find('[data-type="minute"]').attributes('aria-valuetext')).toBe('30')
  })

  it('publishes the typed time as HH:MM text', async () => {
    const wrapper = render()

    await root(wrapper).find('[data-type="hour"]').setValue('10')
    await flushPromises()

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['10:30'])
  })

  it('is empty, not midnight, when no time is set', () => {
    const wrapper = render({ modelValue: '' })

    // The part announces an unset segment as empty; it is never rendered as hour 00.
    expect(root(wrapper).find('[data-type="hour"]').attributes('aria-valuetext')).toBe('Empty')
  })

  it('exposes neither the locale nor the clock as a prop', () => {
    const props = Object.keys(AppTimeInput.props ?? {})

    expect(props).not.toContain('locale')
    expect(props).not.toContain('hourCycle')
    expect(props).not.toContain('granularity')
  })

  it('honours disabled', () => {
    const wrapper = render({ disabled: true })

    expect(root(wrapper).attributes('data-disabled')).not.toBeUndefined()
  })
})
