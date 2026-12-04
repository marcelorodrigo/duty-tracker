<script setup lang="ts">
import { ref, watch } from 'vue'
import SetupWizard from '~/components/SetupWizard.vue'
import { useSetup } from '~/composables/useSetup'

/**
 * What the window shows first (#504): the first-run wizard, or the app.
 *
 * The decision starts as the store's answer (`setup:status`), not a flag in the window, so a reset makes
 * the wizard due again the moment its status lands. Two waits are deliberate:
 *
 * - nothing is rendered until the status has been read, because a home screen that flashes before the
 *   wizard would be exactly the empty app this screen exists to replace;
 * - a status that cannot be read says so and offers the read again, rather than putting the wizard in
 *   front of someone who has been using the app for months.
 *
 * `wizardUp` is the gap between the two answers. The status stops saying "due" before the person is
 * finished with the wizard — an import writes the five tables, so the store counts as set up from that
 * moment — and the summary of what arrived has not been read yet. The wizard therefore stays up until it
 * says it is done, which is the only signal that knows when the last step was read.
 */
const { status, pending, error, retry } = useSetup()

const wizardUp = ref(false)

watch(
  () => status.value?.completed,
  (completed) => {
    if (completed === false) {
      wizardUp.value = true
    }
  },
  { immediate: true }
)
</script>

<template>
  <div
    v-if="status === undefined && pending"
    class="flex min-h-screen items-center justify-center"
  >
    <UIcon
      name="i-lucide-loader-circle"
      class="text-muted animate-spin text-2xl"
    />
  </div>

  <div
    v-else-if="status === undefined"
    class="mx-auto max-w-xl px-6 py-16"
  >
    <UAlert
      color="error"
      icon="i-lucide-alert-circle"
      title="Duty Tracker could not tell whether setup is finished"
      :description="error?.message ?? 'The read answered nothing.'"
      data-test="setup-error"
    >
      <template #actions>
        <UButton
          icon="i-lucide-refresh-cw"
          variant="outline"
          color="neutral"
          @click="retry"
        >
          Try again
        </UButton>
      </template>
    </UAlert>
  </div>

  <SetupWizard
    v-else-if="wizardUp"
    @finished="wizardUp = false"
  />

  <slot v-else />
</template>
