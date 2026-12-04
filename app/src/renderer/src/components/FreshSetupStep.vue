<script setup lang="ts">
import FreshSetupForm from '~/components/FreshSetupForm.vue'
import { useProfile } from '~/composables/useProfile'

/**
 * The fresh-setup step's read (#504): the profile the form starts from, with its three states. The form
 * is mounted only once the profile has answered, so its values are the stored row — and if the read
 * fails there is nothing to set up from, so the refusal is shown instead of an empty form.
 */
const emit = defineEmits<{ saved: [], back: [] }>()

const { profile, pending, error, save } = useProfile()
</script>

<template>
  <div>
    <div
      v-if="pending && profile === undefined"
      class="flex justify-center py-10"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="text-muted animate-spin text-2xl"
      />
    </div>

    <UAlert
      v-else-if="error !== null && profile === undefined"
      color="error"
      icon="i-lucide-alert-circle"
      title="Your profile could not be read"
      :description="error.message"
    />

    <FreshSetupForm
      v-if="profile"
      :profile="profile"
      :save="save"
      @saved="emit('saved')"
      @back="emit('back')"
    />
  </div>
</template>
