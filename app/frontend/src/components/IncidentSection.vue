<script setup lang="ts">
import { computed, ref, watch, type ComponentPublicInstance } from 'vue'
import type { Incident } from '~/contract/incident'
import type { OnCallPeriod } from '~/contract/on-call-period'
import AppAlert from '~/components/AppAlert.vue'
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'
import AppMenu from '~/components/AppMenu.vue'
import IncidentDeleteModal from '~/components/IncidentDeleteModal.vue'
import IncidentDialog from '~/components/IncidentDialog.vue'
import IncidentOvertimeSummary from '~/components/IncidentOvertimeSummary.vue'
import IncidentShortStopModal from '~/components/IncidentShortStopModal.vue'
import { useIncidentSheet } from '~/composables/useIncidentSheet'
import { useIncidents } from '~/composables/useIncidents'
import { useNow } from '~/composables/useNow'
import { formatDateTime, minutePart, periodStatus } from '~/utils/dates'

/**
 * The period's incidents (#501): the card grid, the sheet that logs, edits and stops one, and the
 * confirmations that delete or discard it. The list, the dialog's state and the four writes are
 * `useIncidents`'s; this component is the segment's body. A running incident is pinned from its own
 * query so Start stays hidden and Stop stays reachable even when the list is paginated.
 *
 * A card grid rather than the ledger table (#604): incidents are few and unrelated, so a period
 * with one incident would otherwise strand a single 44 px row in an empty pane. Each card leads
 * with the incident glyph, then the window and the overtime the calculation claims for it — the
 * input an earnings and a report figure is built from. A window in the future is valid inside its
 * period, so every period offers the log action.
 */
const props = defineProps<{
  period: OnCallPeriod
  /** Set when the tray's "Log incident" (#506) asked for the sheet with `?incident=new`. */
  autoOpenCreate?: boolean
}>()

const emit = defineEmits<{
  /** The request is consumed, whether or not the dialog opened; the screen can drop its query. */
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
  startPending,
  runningIncident,
  openCreateDialog,
  openEditDialog,
  openStopDialog,
  closeDialog,
  openDeleteModal,
  closeDeleteModal,
  start,
  save,
  remove
} = useIncidents(props.period.id)

const { request } = useIncidentSheet()
const { now, retry: refreshNow } = useNow()

const shortStopOpen = ref(false)
const shortStopIncident = ref<Incident | null>(null)
const starting = ref(false)

const canStart = computed(
  () =>
    now.value !== null &&
    runningIncident.value === null &&
    periodStatus(props.period.startDateTime, props.period.endDateTime, now.value) === 'active'
)

const displayedIncidents = computed(() => {
  const running = runningIncident.value

  if (
    running?.onCallPeriodId === props.period.id &&
    !incidents.value.some((incident) => incident.id === running.id)
  ) {
    return [running, ...incidents.value]
  }

  return incidents.value
})

const stopEnd = computed(() => {
  if (now.value === null) {
    return null
  }

  const current = minutePart(now.value)
  const periodEnd = minutePart(props.period.endDateTime)

  return current < periodEnd ? current : periodEnd
})

/**
 * A card's two actions behind the one compact `…` control in its footer, so the card offers Edit
 * and Delete without two buttons competing with the incident name.
 */
const ROW_ACTIONS = [
  { value: 'edit', label: 'Edit…' },
  { value: 'delete', label: 'Delete…', destructive: true }
] as const

const RUNNING_ROW_ACTIONS = [
  { value: 'stop', label: 'Stop incident' },
  { value: 'delete', label: 'Delete…', destructive: true }
] as const

function onRowAction(value: string, incident: Incident): void {
  if (value === 'edit') {
    openEditDialog(incident)

    return
  }

  if (value === 'stop') {
    void stopIncident(incident)

    return
  }

  openDeleteModal(incident)
}

/** Start refreshes the clock first, then creates the running incident at that minute. */
async function startIncident(): Promise<void> {
  if (starting.value) {
    return
  }

  starting.value = true
  try {
    if (!(await refreshNow()) || !canStart.value) {
      return
    }

    await start()
  } finally {
    starting.value = false
  }
}

/**
 * Stop refreshes the clock first, then opens the edit sheet prefilled with now (clamped to the
 * period); a stop in the incident's own minute asks instead.
 */
async function stopIncident(incident: Incident): Promise<void> {
  if (!(await refreshNow())) {
    return
  }
  if (now.value === null || stopEnd.value === null) {
    return
  }

  if (minutePart(now.value) <= minutePart(incident.startDateTime)) {
    shortStopIncident.value = incident
    shortStopOpen.value = true

    return
  }

  openStopDialog(incident, stopEnd.value)
}

function closeShortStop(): void {
  shortStopOpen.value = false
  shortStopIncident.value = null
}

async function discardShortStop(): Promise<void> {
  const incident = shortStopIncident.value

  if (incident === null) {
    return
  }

  if (await remove(incident.id)) {
    closeShortStop()
  }
}

/**
 * The cards the grid draws: the stored incident plus the window as one line, which is both the
 * meta text and its tooltip. A running incident has no end yet, so its line says so.
 */
const rows = computed(() =>
  displayedIncidents.value.map((incident) => ({
    ...incident,
    running: incident.endDateTime === null,
    window:
      incident.endDateTime === null
        ? `${formatDateTime(incident.startDateTime)} → Running`
        : `${formatDateTime(incident.startDateTime)} → ${formatDateTime(incident.endDateTime)}`
  }))
)

/** The grid has no header row to say what it lists; the count line above it does. */
const countLabel = computed(() =>
  displayedIncidents.value.length === 1
    ? '1 incident'
    : `${displayedIncidents.value.length} incidents`
)

/**
 * A request to open the sheet — the header's `Log incident`, the tray's query flag, or both — opens
 * the create dialog and consumes the request, so a reload never fires it again.
 */
function openRequested(): void {
  openCreateDialog()
  emit('opened')
}

// The request counter is module state, so a fresh list starts at whatever the last screen left it
// on. It is the increment that matters, never the value: a mount must not reopen the sheet.
const answeredRequest = ref(request.value)

watch(request, (next) => {
  if (next <= answeredRequest.value) {
    return
  }

  answeredRequest.value = next
  openRequested()
})

watch(
  () => props.autoOpenCreate,
  (asked, previous) => {
    if (asked === true && previous !== true) {
      openRequested()
    }
  },
  { immediate: true }
)

/** The row the confirmation is about; the id is read from it rather than from the template. */
async function confirmDelete(): Promise<void> {
  const incident = deletingIncident.value

  if (incident !== null) {
    await remove(incident.id)
  }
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
  <section
    class="app-segment"
    data-test="incidents"
  >
    <div class="app-segment__body">
      <p
        v-if="pending && displayedIncidents.length === 0"
        class="app-loading"
      >
        Loading…
      </p>

      <AppAlert
        v-else-if="error && displayedIncidents.length === 0"
        tone="err"
        title="The incidents could not be read"
        :description="error.message"
      />

      <template v-else>
        <div
          v-if="canStart"
          class="mb-4 flex justify-end"
        >
          <AppButton
            variant="primary"
            icon="incident"
            :loading="starting || startPending"
            :disabled="starting || startPending"
            data-test="start-incident"
            @click="startIncident"
          >
            Start incident
          </AppButton>
        </div>

        <AppAlert
          v-if="error && displayedIncidents.length > 0"
          tone="err"
          title="More incidents could not be read"
          :description="error.message"
          data-test="incidents-page-error"
        >
          <template #actions>
            <AppButton
              icon="refresh"
              data-test="incidents-retry"
              @click="loadNext"
            >
              Try again
            </AppButton>
          </template>
        </AppAlert>

        <div
          v-if="displayedIncidents.length === 0"
          class="app-incident-empty"
          data-test="no-incidents"
        >
          <p class="app-incident-empty__text">
            No incidents logged for this period.
          </p>
          <AppButton
            icon="create"
            @click="openCreateDialog"
          >
            Log incident
          </AppButton>
        </div>

        <template v-else>
          <p class="app-incident-count">
            {{ countLabel }}
          </p>

          <ul class="app-incident-grid">
            <li
              v-for="row in rows"
              :key="row.id"
              class="app-incident-card"
            >
              <div class="app-incident-card__top">
                <span class="app-incident-card__icon">
                  <AppIcon name="incident" />
                </span>
                <button
                  type="button"
                  class="app-incident-name"
                  :data-test="`incident-row-${row.id}`"
                  :title="row.name"
                  @click.stop="row.running ? stopIncident(row) : openEditDialog(row)"
                >
                  {{ row.name }}
                </button>
              </div>

              <span
                class="app-incident-card__window"
                :title="row.window"
              >
                <AppIcon name="clock" />
                <span class="app-incident-card__window-text">{{ row.window }}</span>
              </span>

              <div class="app-incident-card__footer">
                <AppButton
                  v-if="row.running"
                  variant="primary"
                  :disabled="now === null"
                  data-test="stop-incident"
                  @click="stopIncident(row)"
                >
                  Stop incident
                </AppButton>
                <IncidentOvertimeSummary
                  v-else
                  :incident-id="row.id"
                />
                <AppMenu
                  :label="`Actions for ${row.name}`"
                  :items="row.running ? RUNNING_ROW_ACTIONS : ROW_ACTIONS"
                  @action="(value: string) => onRowAction(value, row)"
                />
              </div>
            </li>

            <li class="app-incident-add">
              <button
                type="button"
                class="app-incident-add__button"
                @click="openCreateDialog"
              >
                <AppIcon name="create" />
                Log incident
              </button>
            </li>
          </ul>
        </template>

        <p
          v-if="hasMore"
          class="app-loading"
        >
          Loading more…
        </p>

        <div
          :ref="setSentinel"
          class="app-sentinel"
        />
      </template>
    </div>

    <IncidentDialog
      v-if="dialogOpen"
      :key="dialogKey"
      :mode="dialogMode"
      :incident="editingIncident"
      :period="period"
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

    <IncidentShortStopModal
      :open="shortStopOpen"
      :incident="shortStopIncident"
      :pending="deletePending"
      @close="closeShortStop"
      @discard="discardShortStop"
    />
  </section>
</template>
