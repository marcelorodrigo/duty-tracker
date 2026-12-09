<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppAlert from '~/components/AppAlert.vue'
import AppButton from '~/components/AppButton.vue'
import OnCallPeriodStatusBadge from '~/components/OnCallPeriodStatusBadge.vue'
import PeriodSegments from '~/components/PeriodSegments.vue'
import { useIncidentSheet } from '~/composables/useIncidentSheet'
import { useNow } from '~/composables/useNow'
import { useOnCallPeriod } from '~/composables/useOnCallPeriod'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import { formatDate, formatDateTime, periodStatus } from '~/utils/dates'

/**
 * `/oncall/:id(\d+)` (#610): one workspace with a segment control, not nested screens behind back
 * buttons.
 *
 * The header carries the range, the exact handover, the one state badge and the segment's actions;
 * the `Incidents` | `Earnings` | `Report` control is the only navigation inside it. The segments are
 * child routes, so a reload, the tray and a deep link land on one, and no segment has a header of
 * its own.
 *
 * `Edit` is not a route: it opens the period sheet, and `?edit` is the deep link the map names.
 * `Log incident` asks the mounted incidents segment to open its sheet through `useIncidentSheet`,
 * because the action is the header's and the list's state is the segment's.
 */
const route = useRoute()
const router = useRouter()

const periodId = computed(() => Number(route.params.id))
const showsIncidents = computed(() => route.name === 'period')

const { period, pending, error, refetch } = useOnCallPeriod(periodId)
const { now } = useNow()
const { openCreate: openIncident } = useIncidentSheet()

const status = computed(() =>
  period.value === undefined || now.value === null
    ? null
    : periodStatus(period.value.startDateTime, period.value.endDateTime, now.value)
)

/** A scheduled period cannot hold an incident yet, so its header offers no action for one. */
const canLog = computed(() => status.value !== 'scheduled')

const range = computed(() =>
  period.value === undefined
    ? ''
    : `${formatDate(period.value.startDateTime)} – ${formatDate(period.value.endDateTime)}`
)

const handover = computed(() =>
  period.value === undefined
    ? ''
    : `${formatDateTime(period.value.startDateTime)} → ${formatDateTime(period.value.endDateTime)}`
)

const { openEdit } = usePeriodSheet()

/**
 * `?edit` is the deep link the route map names: the flag asks for the sheet on the period already
 * on screen, and is cleared as soon as the sheet is open, so a reload or a later visit does not
 * reopen it.
 */
watch(
  () => [route.query.edit, period.value] as const,
  ([edit, loaded]) => {
    if (edit === undefined || loaded === undefined) {
      return
    }

    openEdit(loaded)

    const query = { ...route.query }
    delete query.edit

    void router.replace({ query })
  },
  { immediate: true }
)

function edit(): void {
  if (period.value !== undefined) {
    openEdit(period.value)
  }
}
</script>

<template>
  <div class="app-workspace">
    <header class="app-workspace__header">
      <div class="app-workspace__title-row">
        <div class="app-workspace__title">
          <h1 class="app-workspace__range">
            {{ range }}
          </h1>
          <p class="app-workspace__handover">
            Handover {{ handover }}
          </p>
        </div>

        <OnCallPeriodStatusBadge
          v-if="status"
          :status="status"
        />

        <div class="app-workspace__actions">
          <AppButton
            v-if="showsIncidents && canLog"
            variant="primary"
            icon="create"
            data-test="log-incident"
            @click="openIncident"
          >
            Log incident
          </AppButton>
          <AppButton
            v-if="period"
            icon="edit"
            data-test="edit-period"
            @click="edit"
          >
            Edit
          </AppButton>
        </div>
      </div>

      <PeriodSegments v-if="period" />
    </header>

    <div class="app-workspace__body">
      <p
        v-if="pending"
        class="app-loading"
      >
        Loading…
      </p>

      <AppAlert
        v-else-if="error"
        tone="err"
        title="The period could not be read"
        :description="error.message"
      >
        <template #actions>
          <AppButton
            icon="refresh"
            @click="() => refetch()"
          >
            Try again
          </AppButton>
        </template>
      </AppAlert>

      <RouterView v-else />
    </div>
  </div>
</template>
