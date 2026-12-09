<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import OnCallPeriodCard from '~/components/OnCallPeriodCard.vue'
import OnCallPeriodDeleteModal from '~/components/OnCallPeriodDeleteModal.vue'
import OnCallPeriodStatusBadge from '~/components/OnCallPeriodStatusBadge.vue'
import { useOnCallPeriods } from '~/composables/useOnCallPeriods'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import { formatDateTime } from '~/utils/dates'

/**
 * `/` (#609): the current destination's screen — the period the handover is in, or the one that
 * starts next, with the links into its detail, earnings and report; then the most recent periods
 * that have ended. `New` and `Edit` open the period sheet rather than a route.
 */
const { openCreate, openEdit } = usePeriodSheet()

const {
  currentPeriod,
  pastPeriods,
  pending,
  error,
  now,
  nowError,
  retryNow,
  statusOf,
  deletion: {
    open: deleteOpen,
    period: deletingPeriod,
    pending: deletePending,
    request: requestDelete,
    close: closeDelete,
    confirm: confirmDelete
  }
} = useOnCallPeriods()

const currentStatus = computed(() =>
  currentPeriod.value === null ? null : statusOf(currentPeriod.value)
)

const recentPast = computed(() => pastPeriods.value.slice(0, 3))

function edit(period: OnCallPeriod): void {
  openEdit(period)
}
</script>

<template>
  <UContainer>
    <div class="py-6">
      <div class="mb-6 flex items-center justify-between gap-2">
        <h1 class="text-2xl font-semibold text-highlighted">
          Duty Tracker
        </h1>
        <UButton
          icon="i-lucide-plus"
          @click="openCreate"
        >
          New on-call
        </UButton>
      </div>

      <div class="mb-4 flex justify-end">
        <UButton
          to="/settings/feed"
          icon="i-lucide-calendar-days"
          variant="ghost"
          color="neutral"
          size="sm"
        >
          Calendar feed
        </UButton>
      </div>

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
        title="The periods could not be read"
        :description="error.message"
      />

      <!-- Without the clock nothing can be labelled scheduled, active or past, so the screen says
           so and offers the read again rather than showing an empty list. -->
      <UAlert
        v-else-if="nowError"
        color="error"
        icon="i-lucide-clock-exclamation-point"
        title="The clock could not be read"
        :description="nowError.message"
        data-testid="clock-error"
      >
        <template #actions>
          <UButton
            icon="i-lucide-refresh-cw"
            variant="outline"
            color="neutral"
            @click="retryNow"
          >
            Try again
          </UButton>
        </template>
      </UAlert>

      <section
        v-else-if="currentPeriod"
        class="rounded-lg border border-default p-5"
        data-testid="current-period"
      >
        <OnCallPeriodStatusBadge
          v-if="currentStatus"
          :status="currentStatus"
          class="mb-3"
        />

        <p class="text-sm font-medium text-highlighted">
          {{ formatDateTime(currentPeriod.startDateTime) }} →
          {{ formatDateTime(currentPeriod.endDateTime) }}
        </p>

        <p
          v-if="currentPeriod.holidays.length > 0"
          class="text-muted mt-1 text-xs"
        >
          {{ currentPeriod.holidays.length }}
          {{ currentPeriod.holidays.length === 1 ? 'holiday' : 'holidays' }}
        </p>

        <div class="mt-4 flex flex-wrap gap-2">
          <UButton
            :to="`/oncall/${currentPeriod.id}`"
            icon="i-lucide-calendar-range"
          >
            Open period
          </UButton>
          <UButton
            :to="`/oncall/${currentPeriod.id}/earnings`"
            icon="i-lucide-coins"
            variant="outline"
            color="neutral"
          >
            My Earnings
          </UButton>
          <UButton
            :to="`/oncall/${currentPeriod.id}/report`"
            icon="i-lucide-file-text"
            variant="outline"
            color="neutral"
          >
            Generate Report
          </UButton>
        </div>
      </section>

      <section
        v-else-if="now !== null"
        class="rounded-lg border border-default p-8 text-center"
        data-testid="no-current-period"
      >
        <UIcon
          name="i-lucide-calendar-off"
          class="text-muted mx-auto mb-3 text-4xl"
        />
        <p class="text-sm font-medium text-highlighted">
          No on-call period yet
        </p>
        <p class="text-muted mt-1 text-xs">
          Create one and it becomes the current period on this screen.
        </p>
        <div class="mt-4 flex justify-center gap-2">
          <UButton
            to="/settings/profile"
            variant="outline"
            icon="i-lucide-settings"
          >
            Configure profile
          </UButton>
          <UButton
            icon="i-lucide-plus"
            @click="openCreate"
          >
            Create on-call period
          </UButton>
        </div>
      </section>

      <section
        v-if="recentPast.length > 0"
        class="mt-8 border-t border-default pt-6"
      >
        <div class="mb-4 flex items-center gap-2">
          <UIcon
            name="i-lucide-history"
            class="text-muted size-4"
          />
          <h2 class="text-muted text-sm font-medium">
            Past periods
          </h2>
        </div>

        <div class="space-y-3">
          <OnCallPeriodCard
            v-for="period in recentPast"
            :key="period.id"
            :period="period"
            :now="now"
            @edit="edit"
            @delete="requestDelete"
          />
        </div>

        <div class="mt-3 flex items-center gap-3">
          <RouterLink
            to="/periods"
            class="text-muted hover:text-default inline-flex items-center gap-2 text-sm transition-colors"
          >
            <UIcon name="i-lucide-arrow-right" />
            <span>View all past periods</span>
          </RouterLink>
        </div>
      </section>
    </div>

    <OnCallPeriodDeleteModal
      :open="deleteOpen"
      :period="deletingPeriod"
      :pending="deletePending"
      @close="closeDelete"
      @confirm="confirmDelete"
    />
  </UContainer>
</template>
