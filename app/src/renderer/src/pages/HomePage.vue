<script setup lang="ts">
import { useProfile } from '~/composables/useProfile'

/**
 * The milestone-3 proof route, now read through the query layer rather than the bridge directly.
 * #500 replaces the body with the current on-call period and the past list.
 */
const { profile, pending, error } = useProfile()
</script>

<template>
  <UContainer>
    <div class="flex max-w-2xl flex-col gap-4 py-6">
      <h1 class="text-2xl font-semibold text-highlighted">
        Duty Tracker
      </h1>

      <UAlert
        v-if="error !== null"
        color="error"
        title="The profile could not be read"
        :description="error.message"
      />

      <dl
        v-else-if="profile"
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
        v-else-if="pending"
        class="text-muted"
      >
        Reading the profile…
      </p>

      <UButton
        class="self-start"
        icon="i-lucide-plus"
        label="New period"
        to="/oncall/new"
      />
    </div>
  </UContainer>
</template>
