<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type {
  CompensationRate,
  CompensationRateInput,
  CompensationRateList,
  OvertimeDayType
} from '../../../contract/compensation-rate'
import { api, type Result } from '../api'

/**
 * The temporary debug route #490 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). It drives the four rate operations over the real bridge and renders the
 * envelope each one answers, so a launch proves the whole chain — preload, registry, use case, store —
 * and not only the store. #503 replaces it with the settings screens, and this file goes with it.
 */

const rates = ref<readonly CompensationRate[]>([])
const answer = ref('')

const page = ref('0')
const size = ref('100')
const sort = ref('id')

const dayType = ref<OvertimeDayType>('WEEKDAY')
const id = ref('4')
const label = ref('Weekday 22:30-22:45')
const timeFrom = ref('22:30')
const timeTo = ref('22:45')
const percentage = ref('62.5000')

/** What a create sends: the slot in the boundary's `HH:mm`, the percentage at the column's scale. */
function createInput(): CompensationRateInput {
  return {
    overtimeDayType: dayType.value,
    label: label.value,
    timeFrom: timeFrom.value,
    timeTo: timeTo.value,
    percentage: percentage.value
  }
}

/** The page the form asks for; both the read and the post-mutation refresh go through it. */
function listPage(): Promise<Result<CompensationRateList>> {
  return api().compensationRates.list({
    page: Number(page.value),
    size: Number(size.value),
    sort: sort.value.trim() === '' ? undefined : sort.value
  })
}

async function read(): Promise<void> {
  const result = await listPage()

  if (result.ok) {
    rates.value = result.data.content
  }

  answer.value = JSON.stringify(result, null, 2)
}

/**
 * Re-reads the page after a successful mutation, without touching `answer`: the mutation's own
 * envelope stays on screen, and a refused mutation leaves the rows as they were.
 */
async function refresh(): Promise<void> {
  const result = await listPage()

  if (result.ok) {
    rates.value = result.data.content
  }
}

async function run(operation: 'create' | 'update' | 'delete'): Promise<void> {
  const bridge = api()
  const result =
    operation === 'create'
      ? await bridge.compensationRates.create(createInput())
      : operation === 'update'
        ? await bridge.compensationRates.update({
            id: Number(id.value),
            label: label.value,
            percentage: percentage.value
          })
        : await bridge.compensationRates.delete({ id: Number(id.value) })

  answer.value = JSON.stringify(result, null, 2)

  if (result.ok) {
    await refresh()
  }
}

onMounted(() => void read())
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Compensation rate debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the four compensation-rate operations over the real IPC bridge. A create is
      always an allowance slot for the day type in the form; an update writes only the label and the
      percentage, and a delete is refused for the three base rates.
    </p>

    <div class="grid grid-cols-3 gap-3 text-sm">
      <label
        class="flex flex-col gap-1"
        for="page"
      >
        <span class="text-muted">Page</span>
        <UInput
          id="page"
          v-model="page"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="size"
      >
        <span class="text-muted">Size</span>
        <UInput
          id="size"
          v-model="size"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="sort"
      >
        <span class="text-muted">Sort</span>
        <UInput
          id="sort"
          v-model="sort"
        />
      </label>
    </div>

    <div class="grid grid-cols-3 gap-3 text-sm">
      <label
        class="flex flex-col gap-1"
        for="day-type"
      >
        <span class="text-muted">Day type</span>
        <select
          id="day-type"
          v-model="dayType"
          class="bg-default border-default text-highlighted rounded-md border px-3 py-2"
        >
          <option value="WEEKDAY">
            WEEKDAY
          </option>
          <option value="SATURDAY">
            SATURDAY
          </option>
          <option value="SUNDAY_HOLIDAY">
            SUNDAY_HOLIDAY
          </option>
        </select>
      </label>
      <label
        class="flex flex-col gap-1"
        for="rate-id"
      >
        <span class="text-muted">Rate id (update, delete)</span>
        <UInput
          id="rate-id"
          v-model="id"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="label"
      >
        <span class="text-muted">Label</span>
        <UInput
          id="label"
          v-model="label"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="time-from"
      >
        <span class="text-muted">Time from</span>
        <UInput
          id="time-from"
          v-model="timeFrom"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="time-to"
      >
        <span class="text-muted">Time to</span>
        <UInput
          id="time-to"
          v-model="timeTo"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="percentage"
      >
        <span class="text-muted">Percentage</span>
        <UInput
          id="percentage"
          v-model="percentage"
        />
      </label>
    </div>

    <div class="flex flex-wrap gap-2">
      <UButton
        data-test="read"
        color="neutral"
        label="Read table"
        @click="read()"
      />
      <UButton
        data-test="create"
        label="Create"
        @click="run('create')"
      />
      <UButton
        data-test="update"
        color="neutral"
        label="Update"
        @click="run('update')"
      />
      <UButton
        data-test="delete"
        color="error"
        label="Delete"
        variant="subtle"
        @click="run('delete')"
      />
    </div>

    <table
      v-if="rates.length > 0"
      class="w-full text-left text-sm"
      data-test="rates"
    >
      <thead class="text-muted">
        <tr>
          <th>Id</th>
          <th>Category</th>
          <th>Day type</th>
          <th>Label</th>
          <th>Slot</th>
          <th>Percentage</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="rate in rates"
          :key="rate.id"
          :data-test="`rate-${rate.id}`"
        >
          <td>{{ rate.id }}</td>
          <td>{{ rate.rateCategory }}</td>
          <td>{{ rate.overtimeDayType ?? '—' }}</td>
          <td>{{ rate.label }}</td>
          <td>{{ rate.timeFrom === null ? '—' : `${rate.timeFrom}–${rate.timeTo}` }}</td>
          <td>{{ rate.percentage }}</td>
        </tr>
      </tbody>
    </table>

    <pre
      v-if="answer !== ''"
      data-test="answer"
      class="bg-elevated/50 overflow-auto rounded-md p-4 text-xs"
    >{{ answer }}</pre>
  </div>
</template>
