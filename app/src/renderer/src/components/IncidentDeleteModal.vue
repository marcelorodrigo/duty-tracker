<script setup lang="ts">
import { computed } from 'vue'
import type { Incident } from '../../../contract/incident'
import { formatDateTime } from '~/utils/dates'

/**
 * The confirmation an incident's delete asks for (#501). It names the incident and its window,
 * because the row's other controls sit next to it and a delete has no undo.
 */
const props = defineProps<{
  open: boolean
  incident: Incident | null
  pending: boolean
}>()

const emit = defineEmits<{ close: [], confirm: [] }>()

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
  <UModal
    v-model:open="isOpen"
    title="Delete incident"
    :dismissible="!pending"
    :close="!pending"
  >
    <template #body>
      <p
        v-if="incident"
        class="text-sm text-default"
      >
        This permanently deletes
        <strong>{{ incident.name }}</strong>
        ({{ formatDateTime(incident.startDateTime) }}–{{ formatDateTime(incident.endDateTime) }})
        from the period. Its overtime goes with it, and this action cannot be undone.
      </p>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          variant="ghost"
          color="neutral"
          :disabled="pending"
          @click="emit('close')"
        >
          Cancel
        </UButton>
        <UButton
          color="error"
          :loading="pending"
          data-test="incident-delete-confirm"
          @click="emit('confirm')"
        >
          Delete
        </UButton>
      </div>
    </template>
  </UModal>
</template>
