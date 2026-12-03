<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import OnCallPeriodStatusBadge from '~/components/OnCallPeriodStatusBadge.vue'
import { formatDateShort, formatDateTime, periodStatus } from '~/utils/dates'

/**
 * One period in a list (#500): its status, its handover range, the holidays it holds, and the two
 * actions its screens offer. The whole card is the link, and the action buttons sit on top of it
 * without navigating: `@click.prevent` on their wrapper runs before the anchor's own handler.
 */
const props = defineProps<{
  period: OnCallPeriod
  /** The business wall clock; `null` until `clock:now` has answered. */
  now: string | null
}>()

defineEmits<{ edit: [period: OnCallPeriod], delete: [period: OnCallPeriod] }>()

const status = computed(() =>
  props.now === null
    ? null
    : periodStatus(props.period.startDateTime, props.period.endDateTime, props.now)
)

const holidayCount = computed(() => props.period.holidays.length)
</script>

<template>
  <RouterLink
    :to="`/oncall/${period.id}`"
    class="block rounded-lg border border-default p-4 transition-colors hover:border-accented hover:bg-elevated"
  >
    <div class="flex items-start justify-between gap-4">
      <div class="min-w-0 flex-1">
        <OnCallPeriodStatusBadge
          v-if="status"
          :status="status"
          class="mb-2"
        />

        <p class="text-sm font-medium text-highlighted">
          {{ formatDateTime(period.startDateTime) }} → {{ formatDateTime(period.endDateTime) }}
        </p>

        <p
          v-if="holidayCount > 0"
          class="text-muted mt-1 text-xs"
        >
          {{ holidayCount }} {{ holidayCount === 1 ? 'holiday' : 'holidays' }}
        </p>

        <ul
          v-if="holidayCount > 0"
          class="text-muted mt-2 space-y-1 border-l-2 border-default py-1 pl-3 text-xs"
        >
          <li
            v-for="holiday in period.holidays"
            :key="holiday.date"
          >
            {{ holiday.name || 'Holiday' }} • {{ formatDateShort(holiday.date) }}
          </li>
        </ul>
      </div>

      <!-- `prevent` keeps the buttons from following the card's link. -->
      <div
        class="flex shrink-0 gap-1"
        @click.prevent
      >
        <UButton
          :aria-label="`Edit the period from ${formatDateShort(period.startDateTime)}`"
          icon="i-lucide-pencil"
          variant="ghost"
          size="sm"
          color="neutral"
          @click="$emit('edit', period)"
        />
        <UButton
          :aria-label="`Delete the period from ${formatDateShort(period.startDateTime)}`"
          icon="i-lucide-trash-2"
          variant="ghost"
          size="sm"
          color="error"
          @click="$emit('delete', period)"
        />
      </div>
    </div>
  </RouterLink>
</template>
