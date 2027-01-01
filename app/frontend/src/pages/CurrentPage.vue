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
 * `/` (#611): the workspace of the period in progress, the off-call welcome timeline when no
 * period is in progress, or the state vocabulary's empty pane when no period exists yet.
 *
 * The active period is the same workspace `/oncall/:id` draws — one header, one segment control,
 * one incidents display. Only the period in progress opens it; a scheduled period waits as a
 * handover on the timeline. Choosing another segment leaves `Current` for the period it names:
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

type CurrentView = 'clock-error' | 'loading' | 'periods-error' | 'empty' | 'workspace' | 'welcome'

/**
 * One derived screen state, so the timeline guard and the body's alerts cannot disagree. The page
 * walk must finish before the timeline can claim what the future holds.
 */
const view = computed<CurrentView>(() => {
  if (nowError.value !== null) {
    return 'clock-error'
  }

  if (pending.value && periods.value.length === 0) {
    return 'loading'
  }

  if (error.value !== null) {
    return 'periods-error'
  }

  if (activePeriod.value !== null) {
    return 'workspace'
  }

  if (!currentLookupComplete.value) {
    return 'loading'
  }

  if (periods.value.length === 0) {
    return 'empty'
  }

  return 'welcome'
})

const workspacePeriod = computed(() =>
  view.value === 'workspace' ? activePeriod.value : null
)

const welcomeTimeline = computed(() => {
  if (view.value !== 'welcome' || now.value === null) {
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
      v-if="welcomeTimeline"
      :now="welcomeTimeline.now"
      :upcoming="welcomeTimeline.upcoming"
      :past="welcomeTimeline.past"
    />

    <template v-else>
      <PeriodWorkspaceHeader
        :period="workspacePeriod ?? undefined"
        :now="now"
        selected="period"
        heading="Current"
        subheading="The period in progress, or the off-call timeline between handovers"
        @select="selectSegment"
        @log="openIncident"
        @edit="edit"
      />

      <div class="app-workspace__body">
        <AppAlert
          v-if="view === 'clock-error'"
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
          v-else-if="view === 'loading'"
          class="app-loading"
        >
          Loading…
        </p>

        <!-- A page that fails after earlier ones landed still hides the answer: the walk stopped
             before it reached the active period, so the failure stays visible and offers the read
             again rather than letting the rows already read pass for the whole list. -->
        <AppAlert
          v-else-if="view === 'periods-error'"
          tone="err"
          title="The periods could not be read"
          :description="error?.message ?? ''"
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
          v-else-if="view === 'empty'"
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
          v-else-if="workspacePeriod"
          :key="workspacePeriod.id"
          :period="workspacePeriod"
        />
      </div>
    </template>
  </div>
</template>
