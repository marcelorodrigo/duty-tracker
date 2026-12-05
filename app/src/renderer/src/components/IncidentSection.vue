<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import IncidentDeleteModal from '~/components/IncidentDeleteModal.vue'
import IncidentDialog from '~/components/IncidentDialog.vue'
import IncidentOvertimeSummary from '~/components/IncidentOvertimeSummary.vue'
import { useIncidents } from '~/composables/useIncidents'
import { formatDateTime, periodStatus } from '~/utils/dates'

/**
 * The period's incidents (#501): the paged list, the dialog that logs and edits one, and the
 * confirmation that deletes it. The list, the dialog's state and the three writes are
 * `useIncidents`'; this component is the screen around them.
 *
 * A scheduled period offers no log button: every window inside it is in the future, which the domain
 * refuses, so the button would only produce a refusal. Each row shows the overtime the calculation
 * claims for it — the input an earnings and a report figure is built from.
 */
const props = defineProps<{
  period: OnCallPeriod
  /** The business clock; `null` until it has answered, so a status is never guessed. */
  now: string | null
  /** Set when the window arrived from the tray's "Log incident" (#506): open the dialog at once. */
  autoOpenCreate?: boolean
}>()

const emit = defineEmits<{
  /** The dialog the command asked for is open; the screen can drop the query that asked. */
  opened: []
}>()

const {
  incidents,
  pending,
  error,
  hasMore,
  loadNext,
  sentinelRef,
  dialogOpen,
  dialogKey,
  dialogMode,
  editingIncident,
  deleteModalOpen,
  deletingIncident,
  deletePending,
  openCreateDialog,
  openEditDialog,
  closeDialog,
  openDeleteModal,
  closeDeleteModal,
  save,
  remove
} = useIncidents(props.period.id)

const status = computed(() =>
  props.now === null
    ? null
    : periodStatus(props.period.startDateTime, props.period.endDateTime, props.now)
)

/** A scheduled period cannot hold an incident yet; an unread clock does not hide the button. */
const canLog = computed(() => status.value !== 'scheduled')

// The tray's command is a one-shot request, not a mode: open the dialog when asked, tell the screen
// it is done, and let it clear the query so a reload does not reopen it. A second request (the tray
// used again while this screen is open) re-arms it.
const requestHandled = ref(false)

watch(
  () => props.autoOpenCreate,
  (asked) => {
    if (asked === true) {
      requestHandled.value = false
    }
  }
)

watch(
  () => [props.autoOpenCreate, props.now] as const,
  ([asked, now]) => {
    // Without a clock the period's status is unknown, and opening a dialog the outcome forbids is
    // worse than waiting: `useNow` answers within a tick, and its failure is shown on the screen.
    if (asked !== true || now === null || requestHandled.value) {
      return
    }

    requestHandled.value = true

    // The request is consumed either way: a scheduled period refuses the dialog, and leaving the
    // query behind would fire it again on the next visit.
    if (canLog.value) {
      openCreateDialog()
    }

    emit('opened')
  },
  { immediate: true }
)

/** The row the confirmation is about; the id is read from it rather than from the template. */
function confirmDelete(): Promise<void> {
  const incident = deletingIncident.value

  return incident === null ? Promise.resolve() : remove(incident.id)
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
  <section data-test="incidents">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 class="text-lg font-semibold text-highlighted">
        Incidents
      </h2>
      <UButton
        v-if="canLog"
        icon="i-lucide-plus"
        size="sm"
        data-test="log-incident"
        @click="openCreateDialog"
      >
        Log incident
      </UButton>
    </div>

    <p
      v-if="!canLog"
      class="text-muted mb-3 text-sm"
      data-test="incidents-scheduled"
    >
      Incidents can be logged once the on-call period has started.
    </p>

    <div
      v-if="pending && incidents.length === 0"
      class="flex justify-center py-8"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="text-muted animate-spin text-xl"
      />
    </div>

    <!-- Nothing to show yet: the first read failed, so the screen says why rather than rendering an
         empty list. A later page that fails keeps the rows below it and says so there. -->
    <UAlert
      v-else-if="error && incidents.length === 0"
      color="error"
      icon="i-lucide-alert-circle"
      title="The incidents could not be read"
      :description="error.message"
    />

    <div
      v-else-if="incidents.length === 0"
      class="py-8 text-center"
      data-test="no-incidents"
    >
      <UIcon
        name="i-lucide-shield-check"
        class="text-muted mx-auto mb-2 text-3xl"
      />
      <p class="text-muted text-sm">
        No incidents logged for this period.
      </p>
    </div>

    <div
      v-else
      class="space-y-3"
    >
      <UAlert
        v-if="error"
        color="error"
        icon="i-lucide-alert-circle"
        title="More incidents could not be read"
        :description="error.message"
        data-test="incidents-page-error"
      >
        <template #actions>
          <UButton
            icon="i-lucide-refresh-cw"
            variant="outline"
            color="neutral"
            data-test="incidents-retry"
            @click="loadNext"
          >
            Try again
          </UButton>
        </template>
      </UAlert>

      <article
        v-for="incident in incidents"
        :key="incident.id"
        :data-test="`incident-row-${incident.id}`"
        class="flex items-start justify-between gap-3 rounded-lg border border-default p-4"
      >
        <div class="flex-1">
          <p class="text-sm font-medium text-highlighted">
            {{ incident.name }}
          </p>
          <p class="text-muted mt-1 text-xs">
            {{ formatDateTime(incident.startDateTime) }}–{{ formatDateTime(incident.endDateTime) }}
          </p>
          <IncidentOvertimeSummary :incident-id="incident.id" />
        </div>

        <div class="flex gap-1">
          <UButton
            :aria-label="`Edit ${incident.name}`"
            icon="i-lucide-pencil"
            variant="ghost"
            size="sm"
            color="neutral"
            @click="openEditDialog(incident)"
          />
          <UButton
            :aria-label="`Delete ${incident.name}`"
            icon="i-lucide-trash-2"
            variant="ghost"
            size="sm"
            color="error"
            @click="openDeleteModal(incident)"
          />
        </div>
      </article>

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

    <IncidentDialog
      v-if="dialogOpen"
      :key="dialogKey"
      :mode="dialogMode"
      :incident="editingIncident"
      :period="period"
      :now="now"
      :save="save"
      @close="closeDialog"
    />

    <IncidentDeleteModal
      :open="deleteModalOpen"
      :incident="deletingIncident"
      :pending="deletePending"
      @close="closeDeleteModal"
      @confirm="confirmDelete"
    />
  </section>
</template>
