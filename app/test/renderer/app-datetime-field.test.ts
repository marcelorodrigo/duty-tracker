import { DateInput } from '@ui-sdk/vue/date-input'
import { TimeInput } from '@ui-sdk/vue/time-input'
import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import AppDateTimeField from '~/components/AppDateTimeField.vue'
import { appPlugins } from './support/app'

/**
 * AppDateTimeField's contract (#603): one field made of two controls. The date control is at day
 * granularity and writes `YYYY-MM-DD`; the time control is at minute granularity on a 24-hour
 * clock and writes `HH:MM`. The wrapper joins them into the stored `YYYY-MM-DDTHH:MM` wall clock
 * and keeps the time already set when the date changes.
 *
 * The locale is the wrapper's own decision: `en-GB` puts the day first, and no prop exposes it.
 * The model is text, so no date library is imported and no machine zone can shift a date.
 */
function render(
  props: Record<string, unknown> = {},
  error: (() => ReturnType<typeof h>) | null = null
) {
  return mount(AppDateTimeField, {
    props: {
      label: 'Start',
      modelValue: '2026-11-02T14:30',
      ...props
    },
    slots: error === null ? {} : { error },
    global: { plugins: appPlugins() }
  })
}

function dateRoot(wrapper: ReturnType<typeof render>) {
  return wrapper.find('[data-slot="date-input"]')
}

function timeRoot(wrapper: ReturnType<typeof render>) {
  return wrapper.find('[data-slot="time-input"]')
}

function valueOf(root: ReturnType<typeof dateRoot>, type: string) {
  return root.find(`[data-type="${type}"]`).attributes('aria-valuetext')
}

/** The editable segments of one control, in the order the reader sees them. */
function segments(root: ReturnType<typeof dateRoot>) {
  return root
    .findAll('[data-type]')
    .map((segment) => segment.attributes('data-type'))
    .filter((type) => type !== 'literal')
}

describe('AppDateTimeField', () => {
  it('puts the day first, as en-GB writes a date', () => {
    const wrapper = render()

    expect(segments(dateRoot(wrapper))).toEqual(['day', 'month', 'year'])
  })

  it('shows the time on a 24-hour clock at minute granularity', () => {
    const wrapper = render()

    expect(segments(timeRoot(wrapper))).toEqual(['hour', 'minute'])
    expect(wrapper.find('[data-type="dayPeriod"]').exists()).toBe(false)
  })

  it('exposes neither the locale nor the clock as a prop', () => {
    const props = Object.keys(AppDateTimeField.props ?? {})

    expect(props).not.toContain('locale')
    expect(props).not.toContain('hourCycle')
    expect(props).not.toContain('clock')
  })

  it('shows both halves of the wall clock it is given', () => {
    const wrapper = render()

    expect(valueOf(dateRoot(wrapper), 'day')).toBe('02')
    expect(valueOf(dateRoot(wrapper), 'month')).toBe('11')
    expect(valueOf(dateRoot(wrapper), 'year')).toBe('2026')
    expect(valueOf(timeRoot(wrapper), 'hour')).toBe('14')
    expect(valueOf(timeRoot(wrapper), 'minute')).toBe('30')
  })

  it('is one field wired to both controls, with no shared id', async () => {
    const wrapper = render(
      { description: 'When it starts.', invalid: true },
      () => h('span', 'Enter a start.')
    )

    await flushPromises()

    const label = wrapper.find('label')
    const labelId = label.attributes('id')
    const roots = [dateRoot(wrapper), timeRoot(wrapper)]
    const ids = wrapper.findAll('[id]').map((element) => element.attributes('id'))
    const describedBy = wrapper.find('.app-field__error').attributes('id')
    const descriptionId = wrapper.find('.app-field__description').attributes('id')

    expect(new Set(ids).size).toBe(ids.length)
    // The day order names a group, not one input, so the label has no `for` and names both.
    expect(label.attributes('for')).toBeUndefined()

    for (const root of roots) {
      expect(root.attributes('aria-labelledby')).toBe(labelId)
      expect(root.attributes('aria-describedby')).toContain(descriptionId)
      expect(root.attributes('aria-describedby')).toContain(describedBy)
    }
  })

  it('keeps the time already set when the date is typed', async () => {
    const wrapper = render()

    await dateRoot(wrapper).find('[data-type="month"]').setValue('12')
    await dateRoot(wrapper).find('[data-type="day"]').setValue('24')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['2026-12-24T14:30'])
  })

  it('keeps the date already set when the time is typed', async () => {
    const wrapper = render()

    await timeRoot(wrapper).find('[data-type="hour"]').setValue('09')
    await timeRoot(wrapper).find('[data-type="minute"]').setValue('05')

    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual(['2026-11-02T09:05'])
  })

  it('publishes the joined value as the model', () => {
    const wrapper = render()

    expect(wrapper.props('modelValue')).toBe('2026-11-02T14:30')

    wrapper.findComponent(DateInput).vm.$emit('update:value', '2026-12-24')
    wrapper.findComponent(TimeInput).vm.$emit('update:value', '09:05')

    expect(wrapper.emitted('update:modelValue')).toEqual([
      ['2026-12-24T14:30'],
      ['2026-12-24T09:05']
    ])
  })

  it('carries the inline error the field wrapper uses', () => {
    const wrapper = render({ invalid: true }, () => h('span', 'Enter a start.'))

    const error = wrapper.find('.app-field__error')

    expect(wrapper.find('.app-field__label').text()).toBe('Start')
    expect(error.text()).toBe('Enter a start.')
    expect(error.attributes('id')).toBeTruthy()
    expect(dateRoot(wrapper).attributes('aria-invalid')).toBe('true')
    expect(timeRoot(wrapper).attributes('aria-invalid')).toBe('true')
  })

  it('keeps the message out of the field when the field is valid', () => {
    const wrapper = render({ invalid: false }, () => h('span', 'Enter a start.'))

    expect(wrapper.find('.app-field__error').exists()).toBe(false)
  })

  it('binds a day alone for the holiday list', async () => {
    const wrapper = render({ modelValue: '2026-01-06', granularity: 'day' })

    expect(timeRoot(wrapper).exists()).toBe(false)
    expect(valueOf(dateRoot(wrapper), 'day')).toBe('06')

    wrapper.findComponent(DateInput).vm.$emit('update:value', '2026-12-24')
    wrapper.findComponent(DateInput).vm.$emit('update:value', null)
    await flushPromises()

    // A day is the stored `YYYY-MM-DD`, never a wall clock with a midnight invented for it.
    expect(wrapper.emitted('update:modelValue')).toEqual([['2026-12-24'], ['']])
  })
})
