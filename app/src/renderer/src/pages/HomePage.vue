<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, type EngineerProfile } from '../api'

// The typed client and the query layer arrive with #499; this page is the operation's end-to-end
// proof (#487) and the only caller of the bridge today.
const profile = ref<EngineerProfile>()
const error = ref<string>()

onMounted(async () => {
  const result = await api().profile.get()

  if (result.ok) {
    profile.value = result.data
  } else {
    error.value = result.error.message
  }
})
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Duty Tracker
    </h1>

    <UAlert
      v-if="error !== undefined"
      color="error"
      title="The profile could not be read"
      :description="error"
    />

    <dl
      v-else-if="profile !== undefined"
      class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm"
    >
      <dt class="text-muted">
        Working days
      </dt>
      <dd class="text-highlighted">
        {{ profile.workingDays.join(', ') }}
      </dd>
      <dt class="text-muted">
        Work hours
      </dt>
      <dd class="text-highlighted">
        {{ profile.workStartTime }} – {{ profile.workEndTime }}
      </dd>
      <dt class="text-muted">
        Hourly rate
      </dt>
      <dd class="text-highlighted">
        {{ profile.hourlyRate }}
      </dd>
      <dt class="text-muted">
        Standby, weekday &amp; Saturday
      </dt>
      <dd class="text-highlighted">
        {{ profile.standbyWeekdaySaturdayPercentage }}
      </dd>
      <dt class="text-muted">
        Standby, Sunday &amp; holiday
      </dt>
      <dd class="text-highlighted">
        {{ profile.standbyWeekdaySundayHolidayPercentage }}
      </dd>
      <dt class="text-muted">
        Calendar feed
      </dt>
      <dd class="text-highlighted">
        {{ profile.calendarFeedUrl ?? 'None' }}
      </dd>
    </dl>

    <p
      v-else
      class="text-muted"
    >
      Reading the profile…
    </p>

    <UButton
      class="self-start"
      icon="i-lucide-plus"
      label="New period"
    />
  </div>
</template>
