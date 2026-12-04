<script setup lang="ts">
import ProfileForm from '~/components/ProfileForm.vue'
import { useProfile } from '~/composables/useProfile'

/**
 * `/settings/profile` (#503): the one profile, edited as a whole.
 *
 * The page is the read and its three states — reading, refused, absent — and the form is mounted
 * only once the profile has answered, so its values are the stored row rather than a form that fills
 * itself in behind a person who has started typing. A save reconciles the cached profile and marks
 * every calculation stale (`queries/profile.ts`); the confirmation is the mutation's toast.
 *
 * The spinner is the *first* read's, not every read's: a save refetches the profile, and a page that
 * swapped the form for a spinner would throw away the field complaints the refusal just raised. A
 * failed read is shown above the form for the same reason: when the profile is already loaded it is
 * still the row to edit, and replacing the form would discard the drafts and the complaints.
 */
const { profile, pending, error, save } = useProfile()
</script>

<template>
  <div>
    <div
      v-if="pending && profile === undefined"
      class="flex justify-center py-12"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="text-muted animate-spin text-2xl"
      />
    </div>

    <UAlert
      v-else-if="error !== null"
      class="mb-4"
      color="error"
      icon="i-lucide-alert-circle"
      title="The profile could not be read"
      :description="error.message"
    />

    <ProfileForm
      v-if="profile"
      :profile="profile"
      :save="save"
    />

    <p
      v-else-if="error === null && !pending"
      class="text-muted py-12 text-center text-sm"
      data-test="no-profile"
    >
      No profile found.
    </p>
  </div>
</template>
