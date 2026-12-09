<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IncidentSection from '~/components/IncidentSection.vue'
import { useNow } from '~/composables/useNow'
import { useOnCallPeriod } from '~/composables/useOnCallPeriod'

/**
 * The `Incidents` segment (#610): the empty-path child of the workspace, so `/oncall/:id` is the
 * segment the route map names and a reload lands on it without a second address.
 *
 * The list and its sheet are `IncidentSection`'s; this segment reads the period the workspace has
 * already cached and consumes the tray's `?incident=new` flag, clearing it as soon as the request
 * is handled so a reload does not reopen the sheet.
 */
const route = useRoute()
const router = useRouter()

const periodId = computed(() => Number(route.params.id))
const { period } = useOnCallPeriod(periodId)
const { now } = useNow()

const autoOpenIncident = computed(() => route.query.incident === 'new')

function incidentOpened(): void {
  if (!autoOpenIncident.value) {
    return
  }

  const query = { ...route.query }
  delete query.incident

  void router.replace({ query })
}
</script>

<template>
  <IncidentSection
    v-if="period"
    :key="period.id"
    :period="period"
    :now="now"
    :auto-open-create="autoOpenIncident"
    @opened="incidentOpened"
  />
</template>
