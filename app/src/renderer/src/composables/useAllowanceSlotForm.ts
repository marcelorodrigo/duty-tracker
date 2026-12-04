import Decimal from 'decimal.js'
import { ref, type Ref } from 'vue'
import type {
  CompensationRateInput,
  OvertimeDayType
} from '../../../contract/compensation-rate'
import { fieldErrors as detailsOf, messageForError } from '~/api'
import { rateLabel, ratePercentage, type SlotDraft } from '~/utils/compensation'

/**
 * The allowance table's add form (#503). The table's cells edit a percentage; a cell the table has
 * no row for is added here, and the create is the one operation that can hit the table's unique
 * index — a second row for the same day type and slot.
 *
 * The screen's own rule is the 0–100 range the Nuxt cell clamped to; everything else the operation
 * decides. A refusal that names a field (`VALIDATION_FAILED`, or the domain refusing the percentage)
 * is shown on that input; one that names none — the duplicate, whose message spells out the day type
 * and the slot — is shown under the form, because there is no input it belongs to.
 */

/** What a create sends, before the label is derived. */
export interface AllowanceSlotValues {
  overtimeDayType: OvertimeDayType
  /** `'HH:mm'`. */
  timeFrom: string
  timeTo: string
  percentage: string
}

const DECIMAL = /^\d+(?:\.\d+)?$/

const MAX_PERCENTAGE = new Decimal(100)

export interface UseAllowanceSlotFormOptions {
  /** The write: `compensationRates:create`, as the page decided. Rejects when it refuses. */
  save: (input: CompensationRateInput) => Promise<void>
}

export interface UseAllowanceSlotFormResult {
  overtimeDayType: Ref<OvertimeDayType>
  timeFrom: Ref<string>
  timeTo: Ref<string>
  percentage: Ref<string>
  fieldErrors: Ref<Record<string, string>>
  /** A refusal the form has to print itself, because it names no input. */
  formError: Ref<string | null>
  saving: Ref<boolean>
  /** Fills the slot from a missing cell, so the add form starts from the row it was clicked on. */
  fill: (draft: SlotDraft) => void
  submit: () => Promise<void>
}

export function useAllowanceSlotForm(
  options: UseAllowanceSlotFormOptions
): UseAllowanceSlotFormResult {
  const overtimeDayType = ref<OvertimeDayType>('WEEKDAY')
  const timeFrom = ref('')
  const timeTo = ref('')
  const percentage = ref('')

  const fieldErrors = ref<Record<string, string>>({})
  const formError = ref<string | null>(null)
  const saving = ref(false)

  function fill(draft: SlotDraft): void {
    overtimeDayType.value = draft.overtimeDayType
    timeFrom.value = draft.timeFrom
    timeTo.value = draft.timeTo
    fieldErrors.value = {}
    formError.value = null
  }

  function reset(): void {
    timeFrom.value = ''
    timeTo.value = ''
    percentage.value = ''
    fieldErrors.value = {}
    formError.value = null
  }

  function build(): CompensationRateInput | null {
    const errors: Record<string, string> = {}
    const text = percentage.value.trim()

    if (timeFrom.value === '') {
      errors.timeFrom = 'Choose the slot’s start.'
    }

    if (timeTo.value === '') {
      errors.timeTo = 'Choose the slot’s end.'
    }

    if (!DECIMAL.test(text)) {
      errors.percentage = 'Enter a percentage, such as 50.'
    } else if (new Decimal(text).greaterThan(MAX_PERCENTAGE)) {
      errors.percentage = 'The percentage must be between 0 and 100.'
    }

    fieldErrors.value = errors
    formError.value = null

    if (Object.keys(errors).length > 0) {
      return null
    }

    return {
      overtimeDayType: overtimeDayType.value,
      label: rateLabel(overtimeDayType.value, timeFrom.value, timeTo.value),
      timeFrom: timeFrom.value,
      timeTo: timeTo.value,
      percentage: ratePercentage(text)
    }
  }

  async function submit(): Promise<void> {
    if (saving.value) {
      return
    }

    const input = build()

    if (input === null) {
      return
    }

    saving.value = true

    try {
      await options.save(input)
      reset()
    } catch (error) {
      const errors = detailsOf(error)

      fieldErrors.value = errors
      formError.value = Object.keys(errors).length === 0 ? messageForError(error) : null
    } finally {
      saving.value = false
    }
  }

  return {
    overtimeDayType,
    timeFrom,
    timeTo,
    percentage,
    fieldErrors,
    formError,
    saving,
    fill,
    submit
  }
}
