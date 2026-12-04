<script setup lang="ts">
import { computed } from 'vue'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import { formatDate } from '~/utils/dates'

/**
 * The confirmation every period delete asks for (#500). It names the range being removed and says
 * what the cascade takes with it, because the store deletes the period's incidents and holidays in
 * the same statement and there is no undo.
 */
const props = defineProps<{
  open: boolean
  period: OnCallPeriod | null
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

const range = computed(() => {
  if (props.period === null) {
    return ''
  }

  return `${formatDate(props.period.startDateTime)} to ${formatDate(props.period.endDateTime)}`
})
</script>

<template>
  <UModal
    v-model:open="isOpen"
    title="Delete on-call period"
    :dismissible="!pending"
    :close="!pending"
  >
    <template #body>
      <p
        v-if="period"
        class="text-sm text-default"
      >
        This permanently deletes the on-call period from
        <strong>{{ range }}</strong>, together with its holidays and incidents. This action cannot be
        undone.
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
          @click="emit('confirm')"
        >
          Delete
        </UButton>
      </div>
    </template>
  </UModal>
</template>
