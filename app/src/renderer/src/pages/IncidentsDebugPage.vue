<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { Incident, IncidentList, IncidentLogInput } from '../../../contract/incident'
import { api, type Result } from '../api'

/**
 * The temporary debug route #493 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). It drives the five incident operations over the real bridge and renders the
 * envelope each one answers, so a launch proves the whole chain — preload, registry, use case, store —
 * and not only the store. #501 replaces it with the incident screens, and this file goes with it.
 *
 * The form is deliberately blunt: one period id, one incident id, one name and one window, in the
 * store's own `YYYY-MM-DDTHH:MM` text. An incident inside working hours is accepted here, because
 * logging one is a valid row; the refusal is the overtime calculation's (#495).
 */

const incidents = ref<readonly Incident[]>([])
const answer = ref('')

const onCallPeriodId = ref('1')
const page = ref('0')
const size = ref('20')
const sort = ref('')

const id = ref('1')
const name = ref('INC-1981 Database failover')
const startDateTime = ref('2025-12-01T02:00')
const endDateTime = ref('2025-12-01T04:00')

/** What a log sends: the period it belongs to and the incident's own values. */
function logInput(): IncidentLogInput {
  return {
    onCallPeriodId: Number(onCallPeriodId.value),
    name: name.value,
    startDateTime: startDateTime.value,
    endDateTime: endDateTime.value
  }
}

/** The page the form asks for; both the read and the post-mutation refresh go through it. */
function listPage(): Promise<Result<IncidentList>> {
  return api().incidents.list({
    onCallPeriodId: Number(onCallPeriodId.value),
    page: Number(page.value),
    size: Number(size.value),
    sort: sort.value.trim() === '' ? undefined : sort.value
  })
}

async function read(): Promise<void> {
  const result = await listPage()

  if (result.ok) {
    incidents.value = result.data.content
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
    incidents.value = result.data.content
  }
}

async function run(operation: 'log' | 'get' | 'update' | 'delete'): Promise<void> {
  const bridge = api()
  const result =
    operation === 'log'
      ? await bridge.incidents.log(logInput())
      : operation === 'get'
        ? await bridge.incidents.get({ id: Number(id.value) })
        : operation === 'update'
          ? await bridge.incidents.update({
              id: Number(id.value),
              name: name.value,
              startDateTime: startDateTime.value,
              endDateTime: endDateTime.value
            })
          : await bridge.incidents.delete({ id: Number(id.value) })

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
      Incident debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the five incident operations over the real IPC bridge. An incident is logged
      against the period in the form, read back by id, updated in place and deleted; the list is the
      period's page, earliest first unless the sort field says otherwise.
    </p>

    <div class="grid grid-cols-4 gap-3 text-sm">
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

    <div class="grid grid-cols-2 gap-3 text-sm">
      <label
        class="flex flex-col gap-1"
        for="incident-id"
      >
        <span class="text-muted">Incident id (get, update, delete)</span>
        <UInput
          id="incident-id"
          v-model="id"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="name"
      >
        <span class="text-muted">Name</span>
        <UInput
          id="name"
          v-model="name"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="start-date-time"
      >
        <span class="text-muted">Start (YYYY-MM-DDTHH:MM)</span>
        <UInput
          id="start-date-time"
          v-model="startDateTime"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="end-date-time"
      >
        <span class="text-muted">End (YYYY-MM-DDTHH:MM)</span>
        <UInput
          id="end-date-time"
          v-model="endDateTime"
        />
      </label>
    </div>

    <div class="flex flex-wrap gap-2">
      <UButton
        data-test="read"
        color="neutral"
        label="Read list"
        @click="read()"
      />
      <UButton
        data-test="log"
        label="Log"
        @click="run('log')"
      />
      <UButton
        data-test="get"
        color="neutral"
        label="Read one"
        @click="run('get')"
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
      v-if="incidents.length > 0"
      class="w-full text-left text-sm"
      data-test="incidents"
    >
      <thead class="text-muted">
        <tr>
          <th>Id</th>
          <th>Period</th>
          <th>Name</th>
          <th>Start</th>
          <th>End</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="incident in incidents"
          :key="incident.id"
          :data-test="`incident-${incident.id}`"
        >
          <td>{{ incident.id }}</td>
          <td>{{ incident.onCallPeriodId }}</td>
          <td>{{ incident.name }}</td>
          <td>{{ incident.startDateTime }}</td>
          <td>{{ incident.endDateTime }}</td>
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
