<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import AppAlert from '~/components/AppAlert.vue'
import AppButton from '~/components/AppButton.vue'
import IncidentSection from '~/components/IncidentSection.vue'
import PeriodWorkspaceHeader from '~/components/PeriodWorkspaceHeader.vue'
import WelcomeTimeline from '~/components/WelcomeTimeline.vue'
import { useIncidentSheet } from '~/composables/useIncidentSheet'
import { useOnCallPeriods } from '~/composables/useOnCallPeriods'
import { usePeriodSheet } from '~/composables/usePeriodSheet'

/**
 * `/` (#611): the workspace of the period in progress, the off-call welcome timeline when nothing
 * is in progress, or the state vocabulary's empty pane when no period exists yet.
 *
 * The active period is the same workspace `/oncall/:id` draws — one header, one segment control,
 * one incidents display. Only an active period opens it; a scheduled period is not "current", it
 * is a handover on the timeline. Choosing another segment leaves `Current` for the period it names:
 * `/oncall/:id` is the address a reload, the tray and a deep link land on, so the segment control
 * pushes there rather than growing a second set of child routes under `/`.
 */
const router = useRouter()

const { openCreate, openEdit } = usePeriodSheet()
const { openCreate: openIncident } = useIncidentSheet()

const {
  periods,
  activePeriod,
  upcomingPeriods,
  pastPeriods,
  currentLookupComplete,
  pending,
  error,
  loadNext,
  now,
  nowError,
  retryNow
} = useOnCallPeriods({ findCurrent: true })

/**
 * The off-call timeline's data, or `null` while the screen is loading, failed, has an active period
 * to draw, or has no period at all. The page walk must finish before the timeline can claim what
 * the future holds.
 */
const welcome = computed(() => {
  if (
    now.value === null ||
    activePeriod.value !== null ||
    nowError.value !== null ||
    error.value !== null ||
    !currentLookupComplete.value ||
    periods.value.length === 0
  ) {
    return null
  }

  return {
    now: now.value,
    upcoming: upcomingPeriods.value,
    past: pastPeriods.value
  }
})

function selectSegment(name: string): void {
  const period = activePeriod.value

  if (period === null) {
    return
  }

  void router.push({ name, params: { id: period.id } })
}

function edit(): void {
  const period = activePeriod.value

  if (period !== null) {
    openEdit(period)
  }
}
</script>

<template>
  <div
    class="app-workspace"
    data-test="current-workspace"
  >
    <WelcomeTimeline
      v-if="welcome"
      :now="welcome.now"
      :upcoming="welcome.upcoming"
      :past="welcome.past"
    />

    <template v-else>
      <PeriodWorkspaceHeader
        :period="activePeriod ?? undefined"
        :now="now"
        selected="period"
        heading="Current"
        subheading="The period the handover is in, or the one that starts next"
        @select="selectSegment"
        @log="openIncident"
        @edit="edit"
      />

      <div class="app-workspace__body">
        <AppAlert
          v-if="nowError"
          tone="err"
          title="The clock could not be read"
          description="Nothing can be labelled until it answers."
          data-test="clock-error"
        >
          <template #actions>
            <AppButton
              icon="refresh"
              @click="() => retryNow()"
            >
              Try again
            </AppButton>
          </template>
        </AppAlert>

        <p
          v-if="!nowError && pending && periods.length === 0"
          class="app-loading"
        >
          Loading…
        </p>

        <!-- A page that fails after earlier ones landed still hides the answer: the walk stopped
             before it reached the active period, so the failure stays visible and offers the read
             again rather than letting the rows already read pass for the whole list. -->
        <AppAlert
          v-else-if="!nowError && error"
          tone="err"
          title="The periods could not be read"
          :description="error.message"
          data-test="current-error"
        >
          <template #actions>
            <AppButton
              icon="refresh"
              @click="() => loadNext()"
            >
              Try again
            </AppButton>
          </template>
        </AppAlert>

        <div
          v-else-if="!nowError && currentLookupComplete && activePeriod === null && periods.length === 0"
          class="app-empty"
          data-test="no-current-period"
        >
          <p class="app-empty__title">
            No on-call period yet
          </p>
          <p class="app-empty__description">
            Create one and it becomes the current period here. A period is one handover to the next:
            Monday 14:00 to Monday 14:00.
          </p>
          <div class="app-empty__actions">
            <AppButton
              variant="primary"
              icon="create"
              @click="openCreate"
            >
              New period
            </AppButton>
            <AppButton
              variant="secondary"
              icon="browse"
              to="/periods"
            >
              Browse periods
            </AppButton>
          </div>
        </div>

        <IncidentSection
          v-else-if="activePeriod"
          :key="activePeriod.id"
          :period="activePeriod"
        />

        <p
          v-else-if="!nowError"
          class="app-loading"
        >
          Loading…
        </p>
      </div>
    </template>
  </div>
</template>
