<script setup lang="ts">
import type { EngineerProfile, EngineerProfileInput } from '../../../contract/profile'
import { DAYS_OF_WEEK } from '../../../contract/profile'
import { DAY_LABELS, useProfileForm } from '~/composables/useProfileForm'

/**
 * The profile form (#503). The page mounts it once the read has answered, so its values are the
 * stored profile rather than a form that fills itself in later; the state and rules are
 * `useProfileForm`'s and this component is the four sections around them.
 *
 * Every complaint is shown where it was raised: the form's own (a missing time, a value that is not
 * a number, no working day) and the operation's, which names the input it refused through the
 * envelope's `details`. The rate above 200 is not a rule — the operation accepts it — so it asks for
 * a confirmation instead of refusing.
 */
const props = defineProps<{
  profile: EngineerProfile
  save: (input: EngineerProfileInput) => Promise<void>
}>()

const {
  workingDays,
  workStartTime,
  workEndTime,
  hourlyRate,
  standbyWeekdaySaturdayPercentage,
  standbyWeekdaySundayHolidayPercentage,
  calendarFeedUrl,
  fieldErrors,
  saving,
  confirming,
  toggleDay,
  submit,
  confirmHighRate,
  cancelHighRate
} = useProfileForm({ profile: props.profile, save: props.save })
</script>

<template>
  <form
    class="max-w-3xl space-y-8"
    @submit.prevent="submit"
  >
    <section class="space-y-4">
      <div>
        <h2 class="text-highlighted text-sm font-semibold">
          Work schedule
        </h2>
        <p class="text-muted mt-0.5 text-xs">
          Your typical working days and hours. Every overtime calculation prices work outside this
          window.
        </p>
      </div>

      <div class="space-y-2">
        <p class="text-default text-sm font-medium">
          Working days
        </p>

        <div
          class="flex flex-wrap gap-2"
          role="group"
          aria-label="Working days"
        >
          <UButton
            v-for="day in DAYS_OF_WEEK"
            :key="day"
            type="button"
            size="sm"
            :color="workingDays.includes(day) ? 'primary' : 'neutral'"
            :variant="workingDays.includes(day) ? 'solid' : 'outline'"
            :aria-pressed="workingDays.includes(day)"
            :disabled="saving"
            :data-test="`day-${day}`"
            @click="toggleDay(day)"
          >
            {{ DAY_LABELS[day] }}
          </UButton>
        </div>

        <p
          v-if="fieldErrors.workingDays"
          class="text-error text-xs"
        >
          {{ fieldErrors.workingDays }}
        </p>
      </div>

      <div class="flex flex-col gap-4 sm:flex-row">
        <UFormField
          label="Start time"
          class="flex-1"
          required
          :error="fieldErrors.workStartTime"
        >
          <UInput
            id="work-start-time"
            v-model="workStartTime"
            type="time"
            :disabled="saving"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="End time"
          class="flex-1"
          required
          :error="fieldErrors.workEndTime"
        >
          <UInput
            id="work-end-time"
            v-model="workEndTime"
            type="time"
            :disabled="saving"
            class="w-full"
          />
        </UFormField>
      </div>
    </section>

    <section class="space-y-4">
      <div>
        <h2 class="text-highlighted text-sm font-semibold">
          Compensation
        </h2>
        <p class="text-muted mt-0.5 text-xs">
          Used to estimate the cost of on-call periods and incidents.
        </p>
      </div>

      <UFormField
        label="Hourly rate"
        required
        :error="fieldErrors.hourlyRate"
      >
        <UInput
          id="hourly-rate"
          v-model="hourlyRate"
          inputmode="decimal"
          placeholder="42.50"
          :disabled="saving"
          class="w-full max-w-48"
        />
      </UFormField>
    </section>

    <section class="space-y-4">
      <div>
        <h2 class="text-highlighted text-sm font-semibold">
          Standby hours compensation
        </h2>
        <p class="text-muted mt-0.5 text-xs">
          Percentage of a monthly salary (hourly rate × 160 h) paid per standby day type.
        </p>
      </div>

      <UFormField
        label="Weekday / Saturday"
        required
        :error="fieldErrors.standbyWeekdaySaturdayPercentage"
      >
        <UInput
          id="standby-weekday-saturday"
          v-model="standbyWeekdaySaturdayPercentage"
          inputmode="decimal"
          placeholder="0.067"
          :disabled="saving"
          class="w-full max-w-48"
        />
      </UFormField>

      <UFormField
        label="Sunday / Holiday"
        required
        :error="fieldErrors.standbyWeekdaySundayHolidayPercentage"
      >
        <UInput
          id="standby-sunday-holiday"
          v-model="standbyWeekdaySundayHolidayPercentage"
          inputmode="decimal"
          placeholder="0.084"
          :disabled="saving"
          class="w-full max-w-48"
        />
      </UFormField>
    </section>

    <section class="space-y-4">
      <div>
        <h2 class="text-highlighted text-sm font-semibold">
          Integrations
        </h2>
        <p class="text-muted mt-0.5 text-xs">
          Connect an ICS calendar feed from incident.io to preview on-call periods. Only HTTPS URLs
          from app.incident.io are accepted, and an empty field clears the stored one.
        </p>
      </div>

      <UFormField
        label="Incident.io calendar feed URL"
        :error="fieldErrors.calendarFeedUrl"
      >
        <UInput
          id="calendar-feed-url"
          v-model="calendarFeedUrl"
          type="url"
          placeholder="https://app.incident.io/…"
          :disabled="saving"
          class="w-full"
        />
      </UFormField>
    </section>

    <div class="flex items-center justify-end">
      <UButton
        type="submit"
        icon="i-lucide-save"
        :loading="saving"
        data-test="save-profile"
      >
        Save profile
      </UButton>
    </div>

    <UModal
      :open="confirming"
      title="High hourly rate"
      @update:open="(open: boolean) => { if (!open) cancelHighRate() }"
    >
      <template #body>
        <p class="text-default text-sm">
          The hourly rate of
          <strong>€{{ hourlyRate }}</strong>
          is unusually high. It prices every standby day and every overtime hour, so please confirm
          it is the rate you mean.
        </p>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            :disabled="saving"
            data-test="cancel-high-rate"
            @click="cancelHighRate"
          >
            Cancel
          </UButton>
          <UButton
            :loading="saving"
            data-test="confirm-high-rate"
            @click="confirmHighRate"
          >
            Confirm
          </UButton>
        </div>
      </template>
    </UModal>
  </form>
</template>
