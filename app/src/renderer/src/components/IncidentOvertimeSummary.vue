<script setup lang="ts">
import { computed } from 'vue'
import { useIncidentOvertime } from '~/composables/useIncidentOvertime'
import { overtimeRefusal, overtimeSummary } from '~/utils/overtime'

/**
 * The overtime one incident contributes, as the display's Overtime cell (#501).
 *
 * The segments are the calculation's answer, read per incident (`incidents:calculate`); the summary
 * wording is the report's, built by `utils/overtime.ts`. A refusal is the row's to show: an incident
 * wholly inside working hours is a valid row the calculation will not price, and the domain's
 * `All hours fall within working hours` is an explanation a reader would not get from a toast.
 */
const props = defineProps<{ incidentId: number }>()

const { overtime, pending, error } = useIncidentOvertime(props.incidentId)

const summary = computed(() =>
  overtime.value === undefined ? '' : overtimeSummary(overtime.value.entries)
)

const refusal = computed(() => overtimeRefusal(error.value))
</script>

<template>
  <span
    class="app-incident-overtime"
    data-test="incident-overtime"
  >
    <template v-if="pending">
      Calculating overtime…
    </template>
    <template v-else-if="refusal">
      {{ refusal }}
    </template>
    <template v-else-if="error">
      The overtime could not be calculated: {{ error.message }}
    </template>
    <template v-else-if="summary === ''">
      No overtime was calculated for this incident.
    </template>
    <template v-else>
      {{ summary }}
    </template>
  </span>
</template>
