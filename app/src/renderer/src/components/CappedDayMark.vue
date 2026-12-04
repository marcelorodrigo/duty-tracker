<script setup lang="ts">
/**
 * Whether a standby day hit the 15-hour ceiling (#502): `domain/standby-hours.ts` caps a working day
 * in the middle of a period at 15 hours and marks the day, and a screen that printed only the hours
 * would make a capped day look like a short one.
 *
 * The colour carries the meaning, and the wording says what the hour count is; a day that is not
 * capped says so plainly, because a blank cell reads as something the calculation forgot.
 */
defineProps<{ capped: boolean }>()
</script>

<template>
  <UBadge
    v-if="capped"
    color="warning"
    variant="subtle"
    icon="i-lucide-triangle-alert"
    label="Capped at 15h"
  />
  <span
    v-else
    class="text-muted text-xs"
  >No</span>
</template>
