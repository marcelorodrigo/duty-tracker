<script setup lang="ts">
import { ref, type ComponentPublicInstance } from 'vue'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import OnCallPeriodCard from '~/components/OnCallPeriodCard.vue'
import OnCallPeriodDeleteModal from '~/components/OnCallPeriodDeleteModal.vue'
import { useOnCallPeriods, type OnCallPeriodSort } from '~/composables/useOnCallPeriods'
import { usePeriodSheet } from '~/composables/usePeriodSheet'

/**
 * `/periods` (#609): the ledger — the paged list, newest or oldest first, each row opening its
 * period. The operation is not filtered by status, so the past ones are selected from the pages it
 * answers; the composable keeps asking for pages while none has turned up yet. `Edit…` opens the
 * period sheet, not a route.
 */
const { openEdit } = usePeriodSheet()

const sort = ref<OnCallPeriodSort>('newest')
const sortItems = [
  { label: 'Newest first', value: 'newest' },
  { label: 'Oldest first', value: 'oldest' }
]

const {
  pastPeriods,
  pending,
  error,
  hasMore,
  sentinelRef,
  now,
  nowError,
  retryNow,
  deletion: {
    open: deleteOpen,
    period: deletingPeriod,
    pending: deletePending,
    request: requestDelete,
    close: closeDelete,
    confirm: confirmDelete
  }
} = useOnCallPeriods({ sort })

function edit(period: OnCallPeriod): void {
  openEdit(period)
}

/**
 * The infinite list watches its sentinel ref; a function ref is how the template hands the element
 * over without the compiler mistaking the setup binding for an unused variable.
 */
function setSentinel(element: Element | ComponentPublicInstance | null): void {
  sentinelRef.value = element instanceof HTMLElement ? element : null
}
</script>

<template>
  <UContainer>
    <div class="py-6">
      <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-2">
          <UButton
            to="/"
            icon="i-lucide-arrow-left"
            variant="ghost"
            color="neutral"
            aria-label="Back to the current period"
          />
          <h1 class="text-2xl font-semibold text-highlighted">
            Periods
          </h1>
        </div>

        <USelect
          v-model="sort"
          :items="sortItems"
          aria-label="Order the past periods"
          class="w-40"
        />
      </div>

      <div
        v-if="pending && pastPeriods.length === 0"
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

      <!-- Without the clock nothing can be classified as past, so the screen says so and offers the
           read again instead of claiming there are no past periods. -->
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

      <div
        v-else-if="pastPeriods.length === 0 && !hasMore"
        class="text-muted py-12 text-center text-sm"
        data-testid="no-past-periods"
      >
        No past on-call periods.
      </div>

      <div
        v-else
        class="space-y-3"
      >
        <OnCallPeriodCard
          v-for="period in pastPeriods"
          :key="period.id"
          :period="period"
          :now="now"
          @edit="edit"
          @delete="requestDelete"
        />

        <div
          v-if="hasMore"
          class="flex justify-center py-4"
        >
          <UIcon
            name="i-lucide-loader-circle"
            class="text-muted animate-spin text-xl"
          />
        </div>

        <div
          :ref="setSentinel"
          class="h-px"
        />
      </div>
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
