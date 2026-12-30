<script setup lang="ts">
import { computed } from 'vue'
import type { Incident } from '~/contract/incident'
import AppButton from '~/components/AppButton.vue'
import AppDialog from '~/components/AppDialog.vue'

/**
 * The confirmation a same-minute stop asks for: timestamps have minute precision and the domain
 * refuses an end that is not after the start, so the incident cannot be closed yet. The user can
 * keep it running or discard it.
 */
const props = defineProps<{
  open: boolean
  incident: Incident | null
  pending: boolean
}>()

const emit = defineEmits<{ close: [], discard: [] }>()

const isOpen = computed({
  get: () => props.open,
  set: (open: boolean) => {
    if (!open) {
      emit('close')
    }
  }
})
</script>

<template>
  <AppDialog
    v-model:open="isOpen"
    title="Incident too short"
    size="compact"
    :dismissible="!pending"
  >
    <p
      v-if="incident"
      class="text-12 text-ink"
    >
      <strong>{{ incident.name }}</strong>
      has been running for less than a minute. Keep it running, or discard it and remove it from
      the period.
    </p>

    <template #footer>
      <AppButton
        variant="ghost"
        :disabled="pending"
        data-test="incident-keep-running"
        @click="emit('close')"
      >
        Keep running
      </AppButton>
      <AppButton
        variant="destructive"
        :loading="pending"
        autofocus
        data-test="incident-discard"
        @click="emit('discard')"
      >
        Discard incident
      </AppButton>
    </template>
  </AppDialog>
</template>
