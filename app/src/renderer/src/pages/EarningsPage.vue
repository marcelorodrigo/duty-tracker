<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import CappedDayMark from '~/components/CappedDayMark.vue'
import { useEarnings } from '~/composables/useEarnings'
import { formatDate, formatDateTime } from '~/utils/dates'

/**
 * `oncall/[id]/earnings.vue` (#502): what one on-call period earns.
 *
 * The screen prints the operation's answer and adds no figure of its own: every standby line's hours
 * and amount, every incident's overtime summary and subtotal, and the grand total the domain rounded.
 * The Nuxt screen also showed a standby and an incident subtotal, summed in floats on the client;
 * they are not part of the earnings answer, and a port that derived them could show a figure the
 * calculation never produced. The totals rectangle therefore holds one number.
 *
 * An incident wholly inside working hours has no line at all — the calculation refuses it rather
 * than pricing zero — so the incident table can be empty while the standby half is full.
 */
const route = useRoute()

const periodId = computed(() => Number(route.params.id))

const { earnings, pending, error } = useEarnings(periodId)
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
        My Earnings
      </h1>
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
      title="The earnings could not be calculated"
      :description="error.message"
    />

    <template v-else-if="earnings">
      <section class="mb-6 rounded-lg border border-default p-5">
        <h2 class="mb-2 text-lg font-semibold text-highlighted">
          Summary
        </h2>
        <p class="text-sm">
          <span class="text-muted">Period:</span>
          {{ formatDateTime(earnings.periodStart) }} →
          {{ formatDateTime(earnings.periodEnd) }}
        </p>
      </section>

      <section class="mb-6">
        <h2 class="mb-3 text-lg font-semibold text-highlighted">
          Standby Earnings
        </h2>

        <table
          class="w-full text-left text-sm"
          data-test="standby-lines"
        >
          <thead class="text-muted">
            <tr>
              <th class="py-1 font-medium">
                Date
              </th>
              <th class="py-1 font-medium">
                Day
              </th>
              <th class="py-1 font-medium">
                Compensation
              </th>
              <th class="py-1 font-medium">
                Hours
              </th>
              <th class="py-1 font-medium">
                Capped
              </th>
              <th class="py-1 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="line in earnings.standbyLines"
              :key="line.date"
              :data-test="`standby-${line.date}`"
              class="border-t border-default"
            >
              <td class="py-2">
                {{ formatDate(line.date) }}
              </td>
              <td class="py-2">
                {{ line.dayLabel }}
              </td>
              <td class="py-2">
                {{ line.compensationLabel }}
              </td>
              <td class="py-2 tabular-nums">
                {{ line.hours }}
              </td>
              <td class="py-2">
                <CappedDayMark :capped="line.capped" />
              </td>
              <td class="py-2 text-right tabular-nums">
                €{{ line.amount }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="mb-6">
        <h2 class="mb-3 text-lg font-semibold text-highlighted">
          Incident Earnings
        </h2>

        <p
          v-if="earnings.incidentLines.length === 0"
          class="text-muted py-4 text-sm"
          data-test="no-incidents"
        >
          No incident entries.
        </p>

        <table
          v-else
          class="w-full text-left text-sm"
          data-test="incident-lines"
        >
          <thead class="text-muted">
            <tr>
              <th class="py-1 font-medium">
                Incident
              </th>
              <th class="py-1 font-medium">
                Overtime
              </th>
              <th class="py-1 text-right font-medium">
                Subtotal
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="line in earnings.incidentLines"
              :key="line.incidentId"
              :data-test="`incident-${line.incidentId}`"
              class="border-t border-default"
            >
              <td class="py-2">
                {{ line.incidentName }}
              </td>
              <td class="py-2">
                {{ line.hoursSummary }}
              </td>
              <td class="py-2 text-right tabular-nums">
                €{{ line.subtotal }}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section
        class="rounded-lg border border-default bg-elevated/40 px-6 py-4"
        data-test="grand-total"
      >
        <p class="text-muted text-sm">
          Grand Total (bruto)
        </p>
        <p class="text-highlighted mt-1 text-2xl font-semibold tabular-nums">
          €{{ earnings.grandTotal }}
        </p>
        <p class="text-muted mt-2 text-xs">
          Standby plus incidents, as the calculation rounded it.
        </p>
      </section>

      <RouterLink
        :to="`/oncall/${periodId}/report`"
        class="text-muted hover:text-default mt-4 inline-flex items-center gap-1 text-sm"
      >
        <UIcon name="i-lucide-file-text" />
        <span>Generate the MyHR report</span>
      </RouterLink>
    </template>
  </div>
</template>
