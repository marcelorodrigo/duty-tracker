<script setup lang="ts">
import type { OnCallPeriod } from '../../../contract/on-call-period'
import AppButton from '~/components/AppButton.vue'
import AppDateTimeField from '~/components/AppDateTimeField.vue'
import AppField from '~/components/AppField.vue'
import {
  holidayDateError,
  holidayNameError,
  useOnCallPeriodForm,
  type PeriodFormMode
} from '~/composables/useOnCallPeriodForm'
import { formatDateShort } from '~/utils/dates'

/**
 * The create and edit form (#500, #609, #613): the body of the period sheet, not a screen. The range
 * is two `AppDateTimeField`s at minute precision — the store's unit — and the holiday set is edited
 * row by row and replaced whole on save, which is what the operation does. The sheet owns the title,
 * the footer's actions and the delete that an edit offers, so this component owns the fields alone
 * and exposes the one call the footer needs.
 *
 * The range fields and the holiday date bind wall-clock text, never a date library's value. The
 * wrapper owns `en-GB` and the twenty-four-hour clock, so the form's models are the strings the
 * operations take (`docs/design/report.md` § What the walk deletes).
 *
 * Inline complaints come from two places: the form's own rules (both ends present, the end after the
 * start, a holiday date inside the range and not listed twice) and the ones the boundary or the
 * domain names. The latter carry paths such as `holidays.2.date`, so they land on the row that has
 * to change; everything else was toasted when the mutation settled.
 */
const props = defineProps<{
  mode: PeriodFormMode
  /** The period an edit starts from; a create has none. */
  period?: OnCallPeriod | null
}>()

const {
  startDateTime,
  endDateTime,
  holidays,
  newHolidayDate,
  newHolidayName,
  customHolidayError,
  fieldErrors,
  saving,
  addHoliday,
  removeHoliday,
  save
} = useOnCallPeriodForm({ mode: props.mode, period: props.period })

// The sheet's `Create period` / `Save changes` press: `save` answers whether it landed, so a
// refused save keeps the sheet and its complaints on screen, and `isSaving` is what turns the
// surface's dismissal off while the write is in flight.
defineExpose({ save, isSaving: () => saving.value })
</script>

<template>
  <div>
    <section class="mb-8">
      <h2 class="mb-3 text-sm font-medium text-highlighted">
        Date and time
      </h2>

      <div class="flex flex-col gap-4 sm:flex-row">
        <AppDateTimeField
          v-model="startDateTime"
          label="Start"
          class="flex-1"
          data-test="period-start"
          required
          :invalid="Boolean(fieldErrors.startDateTime)"
          :disabled="saving"
        >
          <template
            v-if="fieldErrors.startDateTime"
            #error
          >
            {{ fieldErrors.startDateTime }}
          </template>
        </AppDateTimeField>

        <AppDateTimeField
          v-model="endDateTime"
          label="End"
          class="flex-1"
          data-test="period-end"
          required
          :invalid="Boolean(fieldErrors.endDateTime)"
          :disabled="saving"
        >
          <template
            v-if="fieldErrors.endDateTime"
            #error
          >
            {{ fieldErrors.endDateTime }}
          </template>
        </AppDateTimeField>
      </div>
    </section>

    <section class="mb-8">
      <h2 class="mb-3 text-sm font-medium text-highlighted">
        Holidays
      </h2>

      <div
        v-if="holidays.length > 0"
        class="mb-4 space-y-2"
      >
        <div
          v-for="(holiday, index) in holidays"
          :key="holiday.date"
          class="rounded-lg border border-default p-3"
        >
          <div class="flex items-center gap-3">
            <span class="text-muted w-28 shrink-0 text-sm">
              {{ formatDateShort(holiday.date) }}
            </span>

            <AppField
              class="flex-1"
              label="Name"
              :name="`holiday-name-${index}`"
              :invalid="Boolean(holidayNameError(fieldErrors, index))"
            >
              <input
                :id="`holiday-name-${index}`"
                v-model="holiday.name"
                aria-label="Holiday name"
                placeholder="Holiday name (optional)"
                :disabled="saving"
              >
              <template
                v-if="holidayNameError(fieldErrors, index)"
                #error
              >
                {{ holidayNameError(fieldErrors, index) }}
              </template>
            </AppField>

            <AppButton
              variant="destructive"
              size="compact"
              icon="delete"
              :aria-label="`Remove the holiday on ${formatDateShort(holiday.date)}`"
              :disabled="saving"
              @click="removeHoliday(holiday.date)"
            />
          </div>

          <p
            v-if="holidayDateError(fieldErrors, index)"
            class="text-error mt-2 text-xs"
          >
            {{ holidayDateError(fieldErrors, index) }}
          </p>
        </div>
      </div>

      <p
        v-else
        class="text-muted mb-4 text-sm"
      >
        No holidays for this period.
      </p>

      <div class="rounded-lg border border-default p-4">
        <p class="mb-3 text-sm font-medium text-highlighted">
          Add a holiday
        </p>

        <div class="flex flex-col items-start gap-3 sm:flex-row">
          <AppDateTimeField
            v-model="newHolidayDate"
            label="Date"
            class="flex-1"
            granularity="day"
            required
            data-test="holiday-date"
            :invalid="Boolean(customHolidayError)"
            :disabled="saving"
          >
            <template
              v-if="customHolidayError"
              #error
            >
              {{ customHolidayError }}
            </template>
          </AppDateTimeField>

          <AppField
            class="flex-1"
            label="Name (optional)"
            name="holiday-name"
          >
            <input
              id="holiday-name"
              v-model="newHolidayName"
              aria-label="Holiday name"
              placeholder="e.g. Company day off"
              :disabled="saving"
            >
          </AppField>

          <AppButton
            variant="primary"
            icon="create"
            class="sm:mt-6"
            :disabled="saving"
            @click="addHoliday"
          >
            Add
          </AppButton>
        </div>
      </div>
    </section>
  </div>
</template>
