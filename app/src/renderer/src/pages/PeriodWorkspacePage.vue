<script setup lang="ts">
import { computed, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import IncidentSection from '~/components/IncidentSection.vue'
import OnCallPeriodDeleteModal from '~/components/OnCallPeriodDeleteModal.vue'
import OnCallPeriodStatusBadge from '~/components/OnCallPeriodStatusBadge.vue'
import { useNow } from '~/composables/useNow'
import { useOnCallPeriod } from '~/composables/useOnCallPeriod'
import { useOnCallPeriodDelete } from '~/composables/useOnCallPeriodDelete'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import { formatDateShort, formatDateTime, periodStatus } from '~/utils/dates'

/**
 * `/oncall/:id(\d+)` (#609): the workspace is the parent of the `Earnings` and `Report` segments,
 * so it renders its Incidents body only while no segment is matched. The range, the status, the
 * incidents and their overtime, and the holidays are here; the incidents have a component of their
 * own (`IncidentSection.vue`) so the dialog's state is only built while that body is shown.
 *
 * `Edit` is not a route: it opens the period sheet, and `?edit` is the deep link the map names.
 */
const route = useRoute()
const router = useRouter()

const periodId = computed(() => Number(route.params.id))
const showsIncidents = computed(() => route.name === 'period')

const { period, pending, error } = useOnCallPeriod(periodId)
const { now } = useNow()

const status = computed(() =>
  period.value === undefined || now.value === null
    ? null
    : periodStatus(period.value.startDateTime, period.value.endDateTime, now.value)
)

/**
 * The tray's "Log incident" (#506) arrives as `?incident=new`. The query is cleared as soon as the
 * dialog is open, so a reload or a later visit shows the screen without the dialog.
 */
const autoOpenIncident = computed(() => route.query.incident === 'new')

function incidentOpened(): void {
  if (!autoOpenIncident.value) {
    return
  }

  const query = { ...route.query }
  delete query.incident

  void router.replace({ query })
}

const {
  open: deleteOpen,
  period: deletingPeriod,
  pending: deletePending,
  request: requestDelete,
  close: closeDelete,
  confirm: confirmDelete
} = useOnCallPeriodDelete({
  onDeleted: () => {
    void router.push('/')
  }
})

const { openEdit } = usePeriodSheet()

/**
 * `?edit` is the deep link the route map names (`docs/design/screens.md`): the flag asks for the
 * sheet on the period already on screen, and is cleared as soon as the sheet is open, so a reload
 * or a later visit does not reopen it.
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
  <UContainer>
    <div
      v-if="showsIncidents"
      class="py-6"
    >
      <div
        v-if="pending"
        class="flex justify-center py-12"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="text-muted animate-spin text-2xl"
        />
      </div>

      <UAlert
        v-else-if="error"
        color="error"
        icon="i-lucide-alert-circle"
        title="The period could not be read"
        :description="error.message"
      />

      <template v-else-if="period">
        <div class="mb-6 flex flex-wrap items-center gap-2">
          <UButton
            to="/"
            icon="i-lucide-arrow-left"
            variant="ghost"
            color="neutral"
            aria-label="Back to the periods"
          />
          <h1 class="flex-1 text-2xl font-semibold text-highlighted">
            On-call period
          </h1>

          <UButton
            :to="`/oncall/${period.id}/report`"
            icon="i-lucide-file-text"
            variant="outline"
            color="neutral"
          >
            Generate Report
          </UButton>
          <UButton
            :to="`/oncall/${period.id}/earnings`"
            icon="i-lucide-coins"
            variant="outline"
            color="neutral"
          >
            My Earnings
          </UButton>
          <UButton
            icon="i-lucide-pencil"
            variant="outline"
            color="neutral"
            @click="edit"
          >
            Edit
          </UButton>
          <UButton
            icon="i-lucide-trash-2"
            variant="outline"
            color="error"
            @click="requestDelete(period)"
          >
            Delete
          </UButton>
        </div>

        <section class="mb-8 rounded-lg border border-default p-5">
          <OnCallPeriodStatusBadge
            v-if="status"
            :status="status"
            class="mb-3"
          />

          <p class="text-sm font-medium text-highlighted">
            {{ formatDateTime(period.startDateTime) }} →
            {{ formatDateTime(period.endDateTime) }}
          </p>
        </section>

        <IncidentSection
          :key="period.id"
          :period="period"
          :now="now"
          :auto-open-create="autoOpenIncident"
          class="mb-8"
          @opened="incidentOpened"
        />

        <section>
          <h2 class="mb-3 text-lg font-semibold text-highlighted">
            Holidays
          </h2>

          <ul
            v-if="period.holidays.length > 0"
            class="space-y-2"
          >
            <li
              v-for="holiday in period.holidays"
              :key="holiday.date"
              class="flex items-center justify-between rounded-lg border border-default p-3 text-sm"
            >
              <span class="text-highlighted">{{ holiday.name || 'Holiday' }}</span>
              <span class="text-muted">{{ formatDateShort(holiday.date) }}</span>
            </li>
          </ul>

          <p
            v-else
            class="text-muted text-sm"
          >
            No holidays for this period.
          </p>
        </section>
      </template>
    </div>

    <RouterView />

    <OnCallPeriodDeleteModal
      :open="deleteOpen"
      :period="deletingPeriod"
      :pending="deletePending"
      @close="closeDelete"
      @confirm="confirmDelete"
    />
  </UContainer>
</template>
