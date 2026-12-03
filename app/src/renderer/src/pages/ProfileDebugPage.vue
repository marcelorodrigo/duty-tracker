<script setup lang="ts">
import { ref } from 'vue'
import type { DayOfWeek, EngineerProfileInput } from '../../../contract/profile'
import { api } from '../api'

/**
 * The temporary debug route #489 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). It calls the four profile operations over the real bridge and shows the
 * envelope, so a launch proves the whole chain — preload, registry, use case, store — and not only
 * the store. `#503` replaces it with the settings screens, and this file goes with it.
 */

const workingDays = ref('MONDAY,FRIDAY')
const workStartTime = ref('09:00:00')
const workEndTime = ref('17:00:00')
const hourlyRate = ref('42.50')
const standbyWeekdaySaturdayPercentage = ref('0.07500')
const standbyWeekdaySundayHolidayPercentage = ref('0.09000')
const calendarFeedUrl = ref('')

const answer = ref('')

function payload(): EngineerProfileInput {
  const days = workingDays.value
    .split(',')
    .map((day) => day.trim().toUpperCase())
    .filter((day) => day !== '')

  return {
    workingDays: days as DayOfWeek[],
    workStartTime: workStartTime.value,
    workEndTime: workEndTime.value,
    hourlyRate: optional(hourlyRate.value),
    standbyWeekdaySaturdayPercentage: optional(standbyWeekdaySaturdayPercentage.value),
    standbyWeekdaySundayHolidayPercentage: optional(standbyWeekdaySundayHolidayPercentage.value),
    // Sent raw, blanks included: a blank URL is the one value that clears the stored one, and
    // sending `null` here would be indistinguishable from leaving the field alone (#489's rule).
    calendarFeedUrl: calendarFeedUrl.value.trim()
  }
}

/** An optional decimal: blank omits the key, so create defaults and update keeps the stored value. */
function optional(value: string): string | undefined {
  const trimmed = value.trim()

  return trimmed === '' ? undefined : trimmed
}

async function run(operation: 'create' | 'get' | 'update' | 'delete'): Promise<void> {
  const bridge = api()
  const result =
    operation === 'create'
      ? await bridge.profile.create(payload())
      : operation === 'update'
        ? await bridge.profile.update(payload())
        : operation === 'delete'
          ? await bridge.profile.delete()
          : await bridge.profile.get()

  answer.value = JSON.stringify(result, null, 2)
}
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Profile debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the four profile operations over the real IPC bridge. Working days and both
      work times are required. A blank hourly rate or standby percentage keeps the stored one on
      update (create gets the Java default), and a blank calendar feed URL clears it.
    </p>

    <div class="grid grid-cols-2 gap-3 text-sm">
      <label
        class="flex flex-col gap-1"
        for="working-days"
      >
        <span class="text-muted">Working days</span>
        <UInput
          id="working-days"
          v-model="workingDays"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="work-start-time"
      >
        <span class="text-muted">Work start</span>
        <UInput
          id="work-start-time"
          v-model="workStartTime"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="work-end-time"
      >
        <span class="text-muted">Work end</span>
        <UInput
          id="work-end-time"
          v-model="workEndTime"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="hourly-rate"
      >
        <span class="text-muted">Hourly rate</span>
        <UInput
          id="hourly-rate"
          v-model="hourlyRate"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="standby-weekday-saturday"
      >
        <span class="text-muted">Standby, weekday &amp; Saturday</span>
        <UInput
          id="standby-weekday-saturday"
          v-model="standbyWeekdaySaturdayPercentage"
        />
      </label>
      <label
        class="flex flex-col gap-1"
        for="standby-sunday-holiday"
      >
        <span class="text-muted">Standby, Sunday &amp; holiday</span>
        <UInput
          id="standby-sunday-holiday"
          v-model="standbyWeekdaySundayHolidayPercentage"
        />
      </label>
      <label
        class="col-span-2 flex flex-col gap-1"
        for="calendar-feed-url"
      >
        <span class="text-muted">Calendar feed URL</span>
        <UInput
          id="calendar-feed-url"
          v-model="calendarFeedUrl"
        />
      </label>
    </div>

    <div class="flex flex-wrap gap-2">
      <UButton
        data-test="create"
        label="Create"
        @click="run('create')"
      />
      <UButton
        data-test="get"
        color="neutral"
        label="Read"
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

    <pre
      v-if="answer !== ''"
      data-test="answer"
      class="bg-elevated/50 overflow-auto rounded-md p-4 text-xs"
    >{{ answer }}</pre>
  </div>
</template>
