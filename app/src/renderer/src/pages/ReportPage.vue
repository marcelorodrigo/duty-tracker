<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import type { StandbyRateType } from '../../../contract/earnings'
import CappedBadge from '~/components/CappedBadge.vue'
import { useOnCallPeriodReport } from '~/composables/useOnCallPeriodReport'
import { useReportCopy } from '~/composables/useReportCopy'
import { formatDate, formatDateShort, formatDateTime } from '~/utils/dates'
import { OVERTIME_PLAN, standbyOptionLabel, overtimeOptionLabel } from '~/utils/myhr'

/**
 * `oncall/[id]/report.vue` (#502): the MyHR report of one period, and the sheet a reader registers.
 *
 * The report is one answer from `onCallPeriods:getReport` — the day entries, the holidays the
 * calculation priced and the overtime lines already grouped by date, option and allowance
 * percentage — so the screen groups nothing itself. The one grouping it does is presentation: the
 * day entries arrive in date order for the whole period, and MyHR prices a day by its rate type, so
 * they are shown under one heading per rate type, in the order the two options appear on the form.
 *
 * **Copy for MyHR** hands the sheet `utils/myhr.ts` builds to `clipboard:write`. The renderer cannot
 * write the clipboard itself: every renderer permission is denied and Electron is not importable
 * there, so the copy is an operation like the writes it makes to the store.
 */
const route = useRoute()

const periodId = computed(() => Number(route.params.id))

const { report, pending, error } = useOnCallPeriodReport(periodId)
const { copy, pending: copying } = useReportCopy()

/** The form's two standby options, in the order it offers them. */
const RATE_TYPES: readonly StandbyRateType[] = ['WEEKDAY_SATURDAY', 'SUNDAY_HOLIDAY']

/**
 * The day entries per rate type. A group with no day is left out rather than shown empty: a short
 * period can price every day at the same rate, and an empty table would read as a calculation that
 * forgot the others.
 */
const standbyGroups = computed(() =>
  RATE_TYPES.map((rateType) => ({
    rateType,
    option: standbyOptionLabel(rateType),
    lines: (report.value?.standbyLines ?? []).filter((line) => line.rateType === rateType)
  })).filter((group) => group.lines.length > 0)
)

function copyReport(): void {
  const current = report.value

  if (current !== undefined) {
    void copy(current)
  }
}
</script>

<template>
  <div class="py-6">
    <div class="mb-6 flex flex-wrap items-center gap-2">
      <UButton
        :to="`/oncall/${periodId}`"
        icon="i-lucide-arrow-left"
        variant="ghost"
        color="neutral"
        aria-label="Back to the period"
      />
      <h1 class="flex-1 text-2xl font-semibold text-highlighted">
        On-call Period Report
      </h1>
      <UButton
        v-if="report"
        data-test="copy-report"
        icon="i-lucide-clipboard-copy"
        :loading="copying"
        @click="copyReport"
      >
        Copy for MyHR
      </UButton>
    </div>

    <div
      v-if="pending"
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
      title="The report could not be generated"
      :description="error.message"
    />

    <template v-else-if="report">
      <section class="mb-6 rounded-lg border border-default p-5">
        <h2 class="mb-2 text-lg font-semibold text-highlighted">
          Summary
        </h2>
        <p class="text-sm">
          <span class="text-muted">Period:</span>
          {{ formatDateTime(report.periodStart) }} →
          {{ formatDateTime(report.periodEnd) }}
        </p>
        <p class="mt-1 text-sm">
          <span class="text-muted">Incidents:</span>
          {{ report.incidentCount === 0 ? 'No incidents reported' : report.incidentCount }}
        </p>
        <div class="mt-1 text-sm">
          <span class="text-muted">Holidays:</span>
          <ul
            v-if="report.holidays.length > 0"
            class="mt-1 space-y-1"
            data-test="holidays"
          >
            <li
              v-for="holiday in report.holidays"
              :key="holiday.date"
              class="text-highlighted"
            >
              {{ holiday.name || 'Holiday' }}
              <span class="text-muted">{{ formatDateShort(holiday.date) }}</span>
            </li>
          </ul>
          <span
            v-else
            class="text-highlighted"
          >None in this period</span>
        </div>
      </section>

      <section
        v-for="group in standbyGroups"
        :key="group.rateType"
        class="mb-6"
        :data-test="`standby-${group.rateType}`"
      >
        <h2 class="mb-1 text-lg font-semibold text-highlighted">
          Standby — {{ group.option }}
        </h2>
        <p class="text-muted mb-3 text-xs">
          {{ group.lines.length }} standby {{ group.lines.length === 1 ? 'day' : 'days' }} at the
          <span class="font-medium">{{ group.option }}</span> option.
        </p>

        <table class="w-full text-left text-sm">
          <thead class="text-muted">
            <tr>
              <th class="py-1 font-medium">
                Date
              </th>
              <th class="py-1 font-medium">
                Day
              </th>
              <th class="py-1 font-medium">
                Hours
              </th>
              <th class="py-1 font-medium">
                Capped
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="line in group.lines"
              :key="line.date"
              :data-test="`day-${line.date}`"
              class="border-t border-default"
            >
              <td class="py-2">
                {{ formatDate(line.date) }}
              </td>
              <td class="py-2">
                {{ line.dayLabel }}
              </td>
              <td class="py-2 tabular-nums">
                {{ line.hours }}
              </td>
              <td class="py-2">
                <CappedBadge :capped="line.capped" />
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="mb-6">
        <h2 class="mb-1 text-lg font-semibold text-highlighted">
          Overtime
        </h2>
        <p class="text-muted mb-3 text-xs">
          One line per date, option and allowance percentage, as MyHR registers them.
        </p>

        <p
          v-if="report.overtimeLines.length === 0"
          class="text-muted py-4 text-sm"
          data-test="no-overtime"
        >
          No overtime entries.
        </p>

        <table
          v-else
          class="w-full text-left text-sm"
          data-test="overtime-lines"
        >
          <thead class="text-muted">
            <tr>
              <th class="py-1 font-medium">
                Date
              </th>
              <th class="py-1 font-medium">
                Plan
              </th>
              <th class="py-1 font-medium">
                Option
              </th>
              <th class="py-1 font-medium">
                Hours
              </th>
              <th class="py-1 font-medium">
                Incidents
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="line in report.overtimeLines"
              :key="`${line.date}-${line.allowancePercentage ?? 'base'}`"
              class="border-t border-default"
            >
              <td class="py-2">
                {{ formatDate(line.date) }}
              </td>
              <td class="py-2">
                {{ OVERTIME_PLAN }}
              </td>
              <td class="py-2">
                {{ overtimeOptionLabel(line) }}
              </td>
              <td class="py-2 tabular-nums">
                {{ line.hours }}
              </td>
              <td class="text-muted py-2 text-xs">
                {{ line.incidentIds.map((id) => `#${id}`).join(', ') }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
