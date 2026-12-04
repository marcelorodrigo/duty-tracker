import { ref, shallowRef, toValue, type MaybeRefOrGetter, type Ref, type ShallowRef } from 'vue'
import type { CalendarDateTime } from '@internationalized/date'
import type { Incident } from '../../../contract/incident'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import { fieldErrors as detailsOf } from '~/api'
import type { IncidentChange } from '~/queries/incidents'
import { dateTimeOf, minutePart, wallClockOf } from '~/utils/dates'

export type IncidentFormMode = 'create' | 'edit'

export interface UseIncidentFormOptions {
  /** The incident an edit starts from; a create has none. */
  incident?: Incident | null
  /** The period whose window the incident has to stay inside. */
  period: OnCallPeriod
  /**
   * The business clock, so a window in the future is refused where the input is. `null` while the
   * clock is unread or after it failed: the rule is then left out rather than guessed from the
   * machine's clock, which the renderer may not read.
   */
  now: MaybeRefOrGetter<string | null>
  /** The write itself: a log or an update, as the screen that opened the dialog decided. Rejects
   * when the operation refuses. */
  save: (values: IncidentChange) => Promise<void>
}

export interface UseIncidentFormResult {
  name: Ref<string>
  startDateTime: ShallowRef<CalendarDateTime | null>
  endDateTime: ShallowRef<CalendarDateTime | null>
  fieldErrors: Ref<Record<string, string>>
  saving: Ref<boolean>
  submit: () => Promise<void>
}

/**
 * The log and edit dialog's state and rules (#501). One composable for both modes, as the period
 * form is (#500), because the two differ only in where the initial values come from and in what the
 * caller's `save` does with them.
 *
 * The rules here mirror the domain's `LogIncidentValidator` in the order it applied them — a name,
 * a window in the past, the end after the start, the window inside the period — with the form's own
 * wording, so a mistake is marked on the input that caused it. The domain answers the same cases
 * with `INVALID_INCIDENT`, a code that names no field, so the alternative would be a toast that
 * arrives after the dialog has already accepted the input.
 *
 * The operation's answer is what tells the two failures apart: a refusal that names fields
 * (`VALIDATION_FAILED`, or a domain refusal carrying `details`) is shown on those fields, and every
 * other refusal was toasted when the mutation settled, so the form stays as it was.
 */
export function useIncidentForm(options: UseIncidentFormOptions): UseIncidentFormResult {
  const name = ref(options.incident?.name ?? '')
  const startDateTime = shallowRef<CalendarDateTime | null>(
    options.incident ? dateTimeOf(options.incident.startDateTime) : null
  )
  const endDateTime = shallowRef<CalendarDateTime | null>(
    options.incident ? dateTimeOf(options.incident.endDateTime) : null
  )

  const fieldErrors = ref<Record<string, string>>({})
  const saving = ref(false)

  /** The period's window at the store's minute, inclusive at both ends, as the domain reads it. */
  const windowStart = minutePart(options.period.startDateTime)
  const windowEnd = minutePart(options.period.endDateTime)

  /** The form's rules, in one pass. A field keeps the first complaint it earns. */
  function localErrors(start: string | null, end: string | null): Record<string, string> {
    const errors: Record<string, string> = {}

    if (name.value.trim() === '') {
      errors.name = 'Enter the incident’s name.'
    }

    if (start === null) {
      errors.startDateTime = 'Choose the start date and time.'
    }

    if (end === null) {
      errors.endDateTime = 'Choose the end date and time.'
    }

    if (start === null || end === null) {
      return errors
    }

    const now = toValue(options.now)
    const current = now === null ? null : minutePart(now)

    if (current !== null && start > current) {
      errors.startDateTime ??= 'The start cannot be in the future.'
    }

    if (current !== null && end > current) {
      errors.endDateTime ??= 'The end cannot be in the future.'
    }

    if (end <= start) {
      errors.endDateTime ??= 'The end must be after the start.'
    }

    if (start < windowStart || start > windowEnd) {
      errors.startDateTime ??= 'The start must stay inside the on-call period.'
    }

    if (end < windowStart || end > windowEnd) {
      errors.endDateTime ??= 'The end must stay inside the on-call period.'
    }

    return errors
  }

  async function submit(): Promise<void> {
    if (saving.value) {
      return
    }

    const start = startDateTime.value === null ? null : wallClockOf(startDateTime.value)
    const end = endDateTime.value === null ? null : wallClockOf(endDateTime.value)
    const errors = localErrors(start, end)

    fieldErrors.value = errors

    if (Object.keys(errors).length > 0 || start === null || end === null) {
      return
    }

    saving.value = true

    try {
      await options.save({ name: name.value.trim(), startDateTime: start, endDateTime: end })
    } catch (error) {
      // A failure that names fields belongs on the inputs; anything else was toasted when the
      // mutation settled and leaves the dialog open for a retry.
      fieldErrors.value = detailsOf(error)
    } finally {
      saving.value = false
    }
  }

  return { name, startDateTime, endDateTime, fieldErrors, saving, submit }
}
