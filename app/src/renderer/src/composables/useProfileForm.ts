import Decimal from 'decimal.js'
import { ref, type Ref } from 'vue'
import {
  DAYS_OF_WEEK,
  type DayOfWeek,
  type EngineerProfile,
  type EngineerProfileInput
} from '../../../contract/profile'
import { fieldErrors as detailsOf } from '~/api'
import { isDecimalText } from '~/utils/decimal'

/**
 * The profile form's state and rules (#503). The screen is the only writer of the one profile, so it
 * edits every field the update operation takes and sends them all; the operation still decides what
 * a value means, which is why the field complaints that need a rule — a window that does not
 * advance, a rate of one, a standby percentage below the floor, a feed URL that is not
 * `https://app.incident.io/…` — come back from it as `details` and land on the input they name.
 *
 * What is checked here is only what cannot leave the window: a missing time (an empty `type="time"`
 * input), a decimal that is not a number, and an empty set of working days. The first two would be
 * refused by the contract with a shape message; the third by the domain.
 *
 * A window the user did not touch keeps the stored text, sub-minute part included. The time input
 * edits minutes, so an imported profile's `09:00:05` would otherwise be rounded to `09:00:00` by
 * opening and saving the screen.
 */

/** The day buttons' labels, in the calendar order the response answers. */
export const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: 'Mon',
  TUESDAY: 'Tue',
  WEDNESDAY: 'Wed',
  THURSDAY: 'Thu',
  FRIDAY: 'Fri',
  SATURDAY: 'Sat',
  SUNDAY: 'Sun'
}

/**
 * A rate above this is a typo often enough that the form asks before it changes every figure on
 * every screen. It is the Nuxt screen's threshold, kept because it guards a person, not a rule.
 */
const HIGH_HOURLY_RATE = new Decimal(200)

export interface UseProfileFormOptions {
  /** The profile the form starts from; the page mounts it only once the read has answered. */
  profile: EngineerProfile
  /** The write: an update, as the page decided. Rejects when the operation refuses a field. */
  save: (input: EngineerProfileInput) => Promise<void>
}

export interface UseProfileFormResult {
  workingDays: Ref<DayOfWeek[]>
  workStartTime: Ref<string>
  workEndTime: Ref<string>
  hourlyRate: Ref<string>
  standbyWeekdaySaturdayPercentage: Ref<string>
  standbyWeekdaySundayHolidayPercentage: Ref<string>
  calendarFeedUrl: Ref<string>
  fieldErrors: Ref<Record<string, string>>
  saving: Ref<boolean>
  /** A save that is waiting for the high-rate confirmation. */
  confirming: Ref<boolean>
  toggleDay: (day: DayOfWeek) => void
  submit: () => Promise<void>
  confirmHighRate: () => Promise<void>
  cancelHighRate: () => void
}

export function useProfileForm(options: UseProfileFormOptions): UseProfileFormResult {
  const workingDays = ref<DayOfWeek[]>([...options.profile.workingDays])
  const workStartTime = ref(minuteOf(options.profile.workStartTime))
  const workEndTime = ref(minuteOf(options.profile.workEndTime))
  const hourlyRate = ref(options.profile.hourlyRate)
  const standbyWeekdaySaturdayPercentage = ref(
    options.profile.standbyWeekdaySaturdayPercentage
  )
  const standbyWeekdaySundayHolidayPercentage = ref(
    options.profile.standbyWeekdaySundayHolidayPercentage
  )
  const calendarFeedUrl = ref(options.profile.calendarFeedUrl ?? '')

  const fieldErrors = ref<Record<string, string>>({})
  const saving = ref(false)
  const confirming = ref(false)
  /** The request the confirmation is about, so confirming saves what was asked and not a rebuild. */
  const pendingRequest = ref<EngineerProfileInput | null>(null)
  /**
   * The window the operation last confirmed, which is the text `build` compares a time against. The
   * input edits minutes, so a save stores the text it sent; comparing against the profile the form
   * was mounted with would keep re-sending the first window's seconds after a later save moved it.
   */
  const confirmedWorkStartTime = ref(options.profile.workStartTime)
  const confirmedWorkEndTime = ref(options.profile.workEndTime)

  function toggleDay(day: DayOfWeek): void {
    workingDays.value = workingDays.value.includes(day)
      ? workingDays.value.filter((selected) => selected !== day)
      : [...workingDays.value, day]
  }

  /** The request the form's values make, or `null` when a value cannot leave the window. */
  function build(): EngineerProfileInput | null {
    const errors: Record<string, string> = {}

    if (workingDays.value.length === 0) {
      errors.workingDays = 'Choose at least one working day.'
    }

    if (workStartTime.value === '') {
      errors.workStartTime = 'Choose the start time.'
    }

    if (workEndTime.value === '') {
      errors.workEndTime = 'Choose the end time.'
    }

    requireDecimal(errors, 'hourlyRate', hourlyRate.value, '42.50')
    requireDecimal(
      errors,
      'standbyWeekdaySaturdayPercentage',
      standbyWeekdaySaturdayPercentage.value,
      '0.067'
    )
    requireDecimal(
      errors,
      'standbyWeekdaySundayHolidayPercentage',
      standbyWeekdaySundayHolidayPercentage.value,
      '0.084'
    )

    fieldErrors.value = errors

    if (Object.keys(errors).length > 0) {
      return null
    }

    return {
      workingDays: DAYS_OF_WEEK.filter((day) => workingDays.value.includes(day)),
      workStartTime: timeText(workStartTime.value, confirmedWorkStartTime.value),
      workEndTime: timeText(workEndTime.value, confirmedWorkEndTime.value),
      hourlyRate: exactDecimal(hourlyRate.value),
      standbyWeekdaySaturdayPercentage: exactDecimal(
        standbyWeekdaySaturdayPercentage.value
      ),
      standbyWeekdaySundayHolidayPercentage: exactDecimal(
        standbyWeekdaySundayHolidayPercentage.value
      ),
      // Sent as typed, blanks included: a blank URL is the one value that clears the stored one.
      calendarFeedUrl: calendarFeedUrl.value.trim()
    }
  }

  async function send(request: EngineerProfileInput): Promise<void> {
    saving.value = true
    pendingRequest.value = null
    confirming.value = false
    fieldErrors.value = {}

    try {
      await options.save(request)

      // The window is stored as this request spelled it, so a second save of an untouched input
      // keeps the seconds this one wrote rather than the ones the form started from.
      confirmedWorkStartTime.value = request.workStartTime ?? confirmedWorkStartTime.value
      confirmedWorkEndTime.value = request.workEndTime ?? confirmedWorkEndTime.value
    } catch (error) {
      // The operation named a field: it belongs on that input. Everything else was toasted when
      // the mutation settled, so the form keeps the values it has.
      fieldErrors.value = detailsOf(error)
    } finally {
      saving.value = false
    }
  }

  async function submit(): Promise<void> {
    if (saving.value) {
      return
    }

    const request = build()

    if (request === null) {
      return
    }

    if (new Decimal(request.hourlyRate ?? '0').greaterThan(HIGH_HOURLY_RATE)) {
      pendingRequest.value = request
      confirming.value = true
      return
    }

    await send(request)
  }

  async function confirmHighRate(): Promise<void> {
    const request = pendingRequest.value

    if (request !== null) {
      await send(request)
    }
  }

  function cancelHighRate(): void {
    pendingRequest.value = null
    confirming.value = false
  }

  return {
    workingDays,
    workStartTime,
    workEndTime,
    hourlyRate,
    standbyWeekdaySaturdayPercentage,
    standbyWeekdaySundayHolidayPercentage,
    calendarFeedUrl,
    fieldErrors,
    saving,
    confirming,
    toggleDay,
    submit,
    confirmHighRate,
    cancelHighRate
  }
}

/** `'09:00:00'` as the time input binds it: `'09:00'`. */
function minuteOf(stored: string): string {
  return stored.slice(0, 5)
}

/**
 * The time to send: the stored text while the minute the input shows is the stored one, so a
 * sub-minute part survives an untouched field, and `HH:MM:00` once the minute has moved.
 */
function timeText(minute: string, stored: string): string {
  return minuteOf(stored) === minute ? stored : `${minute}:00`
}

/** `'42'` reads `'42.00'`: the contract wants a decimal point, the domain rounds it. */
function exactDecimal(text: string): string {
  const trimmed = text.trim()

  return trimmed.includes('.') ? trimmed : `${trimmed}.00`
}

function requireDecimal(
  errors: Record<string, string>,
  field: string,
  text: string,
  example: string
): void {
  if (!isDecimalText(text.trim())) {
    errors[field] = `Enter a number, such as ${example}.`
  }
}
