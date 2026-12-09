<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import {
  holidayDateError,
  holidayNameError,
  useOnCallPeriodForm,
  type PeriodFormMode
} from '~/composables/useOnCallPeriodForm'
import { formatDateShort } from '~/utils/dates'

/**
 * The create and edit form (#500). The range is two `UInputDate`s at minute precision — the store's
 * unit — and the holiday set is edited row by row and replaced whole on save, which is what the
 * operation does.
 *
 * The fields name `en-GB` and the 24-hour clock themselves: the shell has no locale provider (#608),
 * and the app's stored wall clock is a day-first, 24-hour reading (`docs/design/density.md`).
 * `AppDateTimeField` (#603) is the same decision for the screens #609 lands.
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

const title = computed(() =>
  props.mode === 'create' ? 'New on-call period' : 'Edit on-call period'
)

/** Where Cancel and the back button go: the period being edited, or the home screen. */
const cancelTo = computed(() =>
  props.period === undefined || props.period === null ? '/' : `/oncall/${props.period.id}`
)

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
</script>

<template>
  <UContainer>
    <div class="mx-auto max-w-3xl py-6">
      <div class="mb-8 flex items-center gap-2">
        <RouterLink :to="cancelTo">
          <UButton
            icon="i-lucide-arrow-left"
            variant="ghost"
            color="neutral"
            :aria-label="mode === 'create' ? 'Back to the periods' : 'Back to the period'"
          />
        </RouterLink>
        <h1 class="text-2xl font-semibold text-highlighted">
          {{ title }}
        </h1>
      </div>

      <section class="mb-8">
        <h2 class="mb-3 text-sm font-medium text-highlighted">
          Date and time
        </h2>

        <div class="flex flex-col gap-4 sm:flex-row">
          <UFormField
            label="Start"
            class="flex-1"
            required
            :error="fieldErrors.startDateTime"
          >
            <UInputDate
              v-model="startDateTime"
              locale="en-GB"
              :hour-cycle="24"
              data-test="period-start"
              granularity="minute"
              :disabled="saving"
              class="w-full"
            />
          </UFormField>

          <UFormField
            label="End"
            class="flex-1"
            required
            :error="fieldErrors.endDateTime"
          >
            <UInputDate
              v-model="endDateTime"
              locale="en-GB"
              :hour-cycle="24"
              data-test="period-end"
              granularity="minute"
              :disabled="saving"
              class="w-full"
            />
          </UFormField>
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

              <UFormField
                class="flex-1"
                :error="holidayNameError(fieldErrors, index)"
              >
                <UInput
                  v-model="holiday.name"
                  placeholder="Holiday name (optional)"
                  size="sm"
                  :disabled="saving"
                  class="w-full"
                />
              </UFormField>

              <UButton
                :aria-label="`Remove the holiday on ${formatDateShort(holiday.date)}`"
                icon="i-lucide-trash-2"
                variant="ghost"
                color="error"
                size="sm"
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
            <UFormField
              label="Date"
              class="flex-1"
              :error="customHolidayError ?? undefined"
            >
              <UInputDate
                v-model="newHolidayDate"
                locale="en-GB"
                granularity="day"
                :disabled="saving"
                class="w-full"
              />
            </UFormField>

            <UFormField
              label="Name (optional)"
              class="flex-1"
            >
              <UInput
                v-model="newHolidayName"
                placeholder="e.g. Company day off"
                :disabled="saving"
                class="w-full"
              />
            </UFormField>

            <UButton
              icon="i-lucide-plus"
              class="sm:mt-6"
              :disabled="saving"
              @click="addHoliday"
            >
              Add
            </UButton>
          </div>
        </div>
      </section>

      <div class="flex items-center justify-end gap-3">
        <RouterLink :to="cancelTo">
          <UButton
            variant="outline"
            color="neutral"
          >
            Cancel
          </UButton>
        </RouterLink>

        <UButton
          icon="i-lucide-check"
          :loading="saving"
          @click="save"
        >
          Save
        </UButton>
      </div>
    </div>
  </UContainer>
</template>
