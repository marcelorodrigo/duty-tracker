<script setup lang="ts">
import { DAYS_OF_WEEK, type EngineerProfile, type EngineerProfileInput } from '../../../contract/profile'
import { useFreshSetup } from '~/composables/useFreshSetup'
import { DAY_LABELS } from '~/composables/useProfileForm'

/**
 * The fresh-setup step's two questions (#504): an hourly rate and the working days. The operation keeps
 * everything the request omits, so the window, the standby percentages and the feed URL stay as the seed
 * wrote them. Nor does this screen touch the rate table: the three base rates and the 72 allowance rows
 * are the seed's.
 *
 * The wizard mounts this once the profile read has answered, the way `/settings/profile` mounts its
 * form: the days start as the stored ones rather than as a guess that fills itself in later.
 */
const props = defineProps<{
  profile: EngineerProfile
  save: (input: EngineerProfileInput) => Promise<void>
}>()

const emit = defineEmits<{ saved: [], back: [] }>()

const { hourlyRate, workingDays, fieldErrors, saving, toggleDay, submit } = useFreshSetup({
  profile: props.profile,
  save: props.save
})

async function onSave(): Promise<void> {
  if (await submit()) {
    emit('saved')
  }
}
</script>

<template>
  <form
    class="space-y-6"
    @submit.prevent="onSave"
  >
    <div>
      <h2 class="text-highlighted text-lg font-semibold">
        Start from scratch
      </h2>
      <p class="text-muted mt-1 text-sm">
        Two values are yours to set. The allowance table and the standby percentages ship with the
        app, and both settings screens can change them later.
      </p>
    </div>

    <UFormField
      label="Hourly rate"
      required
      :error="fieldErrors.hourlyRate"
    >
      <UInput
        id="setup-hourly-rate"
        v-model="hourlyRate"
        data-test="hourly-rate"
        inputmode="decimal"
        placeholder="42.50"
        :disabled="saving"
        class="w-48"
      />
    </UFormField>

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

    <div class="flex items-center gap-2">
      <UButton
        type="submit"
        data-test="save-fresh"
        :loading="saving"
      >
        Save and finish
      </UButton>
      <UButton
        type="button"
        variant="ghost"
        color="neutral"
        :disabled="saving"
        @click="emit('back')"
      >
        Back
      </UButton>
    </div>
  </form>
</template>
