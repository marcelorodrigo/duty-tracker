<script setup lang="ts">
import { OVERTIME_DAY_TYPES } from '../../../contract/compensation-rate'
import AllowanceTable from '~/components/AllowanceTable.vue'
import { useAllowanceSlotForm } from '~/composables/useAllowanceSlotForm'
import { useCompensationRates } from '~/composables/useCompensationRates'
import { DAY_TYPE_LABELS } from '~/utils/compensation'

/**
 * `/settings/allowance` (#503): the overtime allowance percentages, 24 slots by three day types.
 *
 * A cell edits one row's percentage. A cell the table has no row for offers Add, which fills the form
 * below with that slot and day type — the form is also how a slot the table is missing entirely is
 * added, and the create it sends is the one operation that can hit the table's unique index. Its
 * duplicate refusal names the day type and the slot rather than a field, so it is printed under the
 * form instead of on an input.
 *
 * A save — either kind — reconciles the cached table and marks every calculation stale
 * (`queries/compensationRates.ts`), because a percentage here prices the hours every screen shows.
 * The spinner is the first read's only: a save refetches the table, and a page that swapped the table
 * for a spinner would lose the cell that was being edited.
 */
const { data, pivotRows, pending, error, updateRate, addRate } = useCompensationRates()

const {
  overtimeDayType,
  timeFrom,
  timeTo,
  percentage,
  fieldErrors,
  formError,
  saving,
  fill,
  submit
} = useAllowanceSlotForm({ save: addRate })
</script>

<template>
  <div>
    <p class="text-muted mb-4 text-sm">
      Overtime allowance percentages applied to your hours.
    </p>

    <UAlert
      color="warning"
      icon="i-lucide-info"
      class="mb-6"
      :ui="{ title: 'text-sm font-medium', description: 'text-sm' }"
    >
      <template #title>
        Disclaimer
      </template>

      <template #description>
        <p class="text-sm">
          Please refer to the
          <a
            class="text-primary underline"
            href="https://jumbosupermarkten.sharepoint.com/:b:/r/sites/HumanResources/Gedeelde%20documenten/HR%20-%20Medewerkersregelingen/Supply%20Chain/Supply%20Chain%20-%20Beloning%20en%20Sociaal%20Begeleidingsregeling/01.03%20UK%20-%20WCA%20Jumbo%20Logistics%202023-2028%20version%20P7-2025.pdf?csf=1&web=1&e=PPFMm6"
            target="_blank"
            rel="noreferrer"
          >Jumbo Logistics Works Council Agreement (WCA)</a>
          for the latest and correct compensation overview.
        </p>
      </template>
    </UAlert>

    <div
      v-if="pending && data === undefined"
      class="flex justify-center py-12"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="text-muted animate-spin text-2xl"
      />
    </div>

    <UAlert
      v-else-if="error"
      color="error"
      icon="i-lucide-alert-circle"
      title="The allowance table could not be read"
      :description="error.message"
    />

    <template v-else>
      <p
        v-if="pivotRows.length === 0"
        class="text-muted py-8 text-center text-sm"
        data-test="no-slots"
      >
        The table has no allowance slots. Add the first one below.
      </p>

      <AllowanceTable
        v-else
        :rows="pivotRows"
        :save="updateRate"
        :add="fill"
      />

      <section class="mt-8 rounded-lg border border-default p-4">
        <h2 class="text-highlighted mb-1 text-sm font-medium">
          Add an allowance slot
        </h2>
        <p class="text-muted mb-4 text-xs">
          A slot the table has no row for: pick the day type, the two boundaries and the percentage.
          A slot that already exists is refused, because the table holds one row per day type and
          slot.
        </p>

        <div class="space-y-3">
          <div
            class="flex flex-wrap gap-2"
            role="group"
            aria-label="Day type"
          >
            <UButton
              v-for="dayType in OVERTIME_DAY_TYPES"
              :key="dayType"
              type="button"
              size="sm"
              :color="overtimeDayType === dayType ? 'primary' : 'neutral'"
              :variant="overtimeDayType === dayType ? 'solid' : 'outline'"
              :aria-pressed="overtimeDayType === dayType"
              :disabled="saving"
              :data-test="`day-type-${dayType}`"
              @click="overtimeDayType = dayType"
            >
              {{ DAY_TYPE_LABELS[dayType] }}
            </UButton>
          </div>

          <div class="flex flex-col gap-3 sm:flex-row">
            <UFormField
              label="From"
              class="flex-1"
              required
              :error="fieldErrors.timeFrom"
            >
              <UInput
                id="slot-time-from"
                v-model="timeFrom"
                type="time"
                :disabled="saving"
                class="w-full"
              />
            </UFormField>

            <UFormField
              label="To"
              class="flex-1"
              required
              :error="fieldErrors.timeTo"
            >
              <UInput
                id="slot-time-to"
                v-model="timeTo"
                type="time"
                :disabled="saving"
                class="w-full"
              />
            </UFormField>

            <UFormField
              label="Percentage"
              class="flex-1"
              required
              :error="fieldErrors.percentage"
            >
              <UInput
                id="slot-percentage"
                v-model="percentage"
                inputmode="decimal"
                placeholder="50"
                :disabled="saving"
                class="w-full"
              />
            </UFormField>

            <UButton
              class="sm:mt-6"
              icon="i-lucide-plus"
              :loading="saving"
              data-test="add-slot"
              @click="submit"
            >
              Add slot
            </UButton>
          </div>

          <p
            v-if="formError !== null"
            class="text-error text-sm"
            data-test="slot-error"
          >
            {{ formError }}
          </p>
        </div>
      </section>
    </template>
  </div>
</template>
