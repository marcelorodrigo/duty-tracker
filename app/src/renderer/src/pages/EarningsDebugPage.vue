<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Earnings, OnCallDayEntry } from '../../../contract/earnings'
import { api } from '../api'

/**
 * The temporary debug route #494 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). It drives the two calculation operations over the real bridge — the day
 * entries of a period and its earnings — and renders the numbers they answer, so a launch proves the
 * whole chain: preload, registry, use case, store, the overtime split and the decimal scale.
 *
 * #502 replaces it with the earnings and MyHR report screens, and this file goes with it.
 */

const onCallPeriodId = ref('1')
const entries = ref<readonly OnCallDayEntry[]>([])
const earnings = ref<Earnings | null>(null)
const answer = ref('')

async function calculate(): Promise<void> {
  const result = await api().onCallPeriods.calculate({ id: Number(onCallPeriodId.value) })

  // A refused read clears the previous period's rows: leaving them on screen beside the error would
  // show numbers that do not belong to the id in the form.
  entries.value = result.ok ? result.data.entries : []

  answer.value = JSON.stringify(result, null, 2)
}

async function readEarnings(): Promise<void> {
  const result = await api().onCallPeriods.getEarnings({ id: Number(onCallPeriodId.value) })

  earnings.value = result.ok ? result.data : null

  answer.value = JSON.stringify(result, null, 2)
}

onMounted(() => {
  void calculate()
  void readEarnings()
})
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Earnings debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the day entries and the earnings of one period over the real IPC bridge.
      Hours leave at four decimals, money at two, and a capped day is marked as such.
    </p>

    <div class="flex flex-wrap items-end gap-3 text-sm">
      <label
        class="flex flex-col gap-1"
        for="on-call-period-id"
      >
        <span class="text-muted">Period id</span>
        <UInput
          id="on-call-period-id"
          v-model="onCallPeriodId"
        />
      </label>
      <UButton
        data-test="calculate"
        color="neutral"
        label="Calculate day entries"
        @click="calculate()"
      />
      <UButton
        data-test="earnings"
        label="Earnings"
        @click="readEarnings()"
      />
    </div>

    <table
      v-if="entries.length > 0"
      class="w-full text-left text-sm"
      data-test="day-entries"
    >
      <thead class="text-muted">
        <tr>
          <th>Date</th>
          <th>Day</th>
          <th>Rate</th>
          <th>Hours</th>
          <th>Capped</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="entry in entries"
          :key="entry.date"
          :data-test="`day-${entry.date}`"
        >
          <td>{{ entry.date }}</td>
          <td>{{ entry.dayLabel }}</td>
          <td>{{ entry.rateType }}</td>
          <td>{{ entry.hours }}</td>
          <td>{{ entry.capped ? 'capped' : '' }}</td>
        </tr>
      </tbody>
    </table>

    <template v-if="earnings !== null">
      <table
        class="w-full text-left text-sm"
        data-test="standby-lines"
      >
        <thead class="text-muted">
          <tr>
            <th>Date</th>
            <th>Day</th>
            <th>Option</th>
            <th>Hours</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="line in earnings.standbyLines"
            :key="line.date"
            :data-test="`standby-${line.date}`"
          >
            <td>{{ line.date }}</td>
            <td>{{ line.dayLabel }}</td>
            <td>{{ line.compensationLabel }}</td>
            <td>{{ line.hours }}</td>
            <td>{{ line.amount }}</td>
          </tr>
        </tbody>
      </table>

      <table
        v-if="earnings.incidentLines.length > 0"
        class="w-full text-left text-sm"
        data-test="incident-lines"
      >
        <thead class="text-muted">
          <tr>
            <th>Incident</th>
            <th>Name</th>
            <th>Hours</th>
            <th>Subtotal</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="line in earnings.incidentLines"
            :key="line.incidentId"
            :data-test="`incident-${line.incidentId}`"
          >
            <td>{{ line.incidentId }}</td>
            <td>{{ line.incidentName }}</td>
            <td>{{ line.hoursSummary }}</td>
            <td>{{ line.subtotal }}</td>
          </tr>
        </tbody>
      </table>

      <p
        class="text-highlighted text-lg font-semibold"
        data-test="grand-total"
      >
        Grand total: {{ earnings.grandTotal }}
      </p>
    </template>

    <pre
      v-if="answer !== ''"
      data-test="answer"
      class="bg-elevated/50 overflow-auto rounded-md p-4 text-xs"
    >{{ answer }}</pre>
  </div>
</template>
