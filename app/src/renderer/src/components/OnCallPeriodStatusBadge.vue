<script setup lang="ts">
import { computed } from 'vue'
import { statusLabel, type PeriodStatus } from '~/utils/dates'

/**
 * The three states a period can be in (#500). The colour is the meaning — green while the handover
 * is in progress, the theme's accent for a period that has not started, muted once it has ended —
 * and the label is the word the old screen used.
 */
const props = defineProps<{ status: PeriodStatus }>()

const color = computed(() => {
  switch (props.status) {
    case 'active':
      return 'success'
    case 'scheduled':
      return 'primary'
    default:
      return 'neutral'
  }
})

const icon = computed(() => {
  switch (props.status) {
    case 'active':
      return 'i-lucide-radio'
    case 'scheduled':
      return 'i-lucide-calendar-clock'
    default:
      return 'i-lucide-history'
  }
})
</script>

<template>
  <UBadge
    :color="color"
    variant="subtle"
    :icon="icon"
    :label="statusLabel(status)"
  />
</template>
