<script setup lang="ts">
import { computed, ref } from 'vue'
import { useSetup } from '~/composables/useSetup'

/**
 * `/settings/data` (#504): the one way back to a first run.
 *
 * The reset empties the store to its seed — periods, holidays, incidents, profile edits and the record
 * of the first run — in one write, so it asks for a confirmation that names all of it. It is also the
 * path a suite walks to prove the wizard without deleting the database file.
 */
const { reset, resetting } = useSetup()

const confirming = ref(false)

/** The modal's own open state, so a dismissal (backdrop, Escape) is the same close as the button. */
const isConfirming = computed({
  get: () => confirming.value,
  set: (open: boolean) => {
    if (!open) {
      confirming.value = false
    }
  }
})

function askToReset(): void {
  confirming.value = true
}

function cancelReset(): void {
  confirming.value = false
}

async function confirmReset(): Promise<void> {
  try {
    await reset()

    confirming.value = false
  } catch {
    // The mutation toasted it and the confirmation stays open, so the button can be pressed again.
  }
}
</script>

<template>
  <div class="max-w-3xl space-y-10">
    <section class="space-y-3">
      <div>
        <h2 class="text-highlighted text-sm font-semibold">
          Start over
        </h2>
        <p class="text-muted mt-0.5 text-xs">
          Resets the app to the state of a fresh install: the shipped profile and rate table, no on-call
          periods, holidays or incidents, and the first-run setup offered again. There is no undo, and
          this build cannot export your data yet, so reset only what you are willing to lose.
        </p>
      </div>

      <UButton
        color="error"
        variant="outline"
        data-test="ask-reset"
        @click="askToReset"
      >
        Reset this app…
      </UButton>
    </section>

    <UModal
      v-model:open="isConfirming"
      title="Reset this app?"
      :dismissible="!resetting"
      :close="!resetting"
    >
      <template #body>
        <p class="text-default text-sm">
          This deletes every on-call period, holiday and incident, every change to the profile and the
          rate table, and reopens the first-run setup. It cannot be undone.
        </p>
      </template>

      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            :disabled="resetting"
            @click="cancelReset"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            data-test="confirm-reset"
            :loading="resetting"
            @click="confirmReset"
          >
            Delete everything and start over
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
