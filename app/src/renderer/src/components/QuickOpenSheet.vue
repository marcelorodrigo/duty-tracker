<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { useRouter } from 'vue-router'
import type { OnCallPeriod } from '../../../contract/on-call-period'
import AppAlert from '~/components/AppAlert.vue'
import AppDialog from '~/components/AppDialog.vue'
import AppField from '~/components/AppField.vue'
import AppIcon from '~/components/AppIcon.vue'
import { useQuickOpen } from '~/composables/useQuickOpen'
import type { IconName } from '~/icons'
import { fetchOnCallPeriodsPage } from '~/queries/onCallPeriods'
import { formatDateTime } from '~/utils/dates'

/**
 * Quick Open (#614): `⌘K` sends the `quick-open` command and this is the palette it opens, over the
 * periods and the four Settings panes. It is a command, not a destination: it earns no source-list
 * row and no route of its own.
 *
 * The list is read when the palette opens, not when the shell mounts, so a window that never asks
 * for it makes no extra read. A period row is the same range the ledger prints; a Settings row is
 * one of the four panes. Choosing one navigates and closes the surface.
 */
interface QuickOpenEntry {
  readonly key: string
  readonly label: string
  readonly icon: IconName
  readonly to: RouteLocationRaw
}

const SETTINGS_PANES: readonly QuickOpenEntry[] = [
  {
    key: 'settings-profile',
    label: 'Settings: Profile',
    icon: 'settings',
    to: { name: 'settings-profile' }
  },
  {
    key: 'settings-allowance',
    label: 'Settings: Allowance',
    icon: 'settings',
    to: { name: 'settings-allowance' }
  },
  {
    key: 'settings-feed',
    label: 'Settings: Calendar feed',
    icon: 'settings',
    to: { name: 'settings-feed' }
  },
  {
    key: 'settings-data',
    label: 'Settings: Data',
    icon: 'settings',
    to: { name: 'settings-data' }
  }
]

const router = useRouter()
const { open, close } = useQuickOpen()

const query = ref('')
const periods = ref<OnCallPeriod[]>([])
const pending = ref(false)
const failed = ref(false)
const search = ref<HTMLInputElement | null>(null)

// Newest first: the period a reader looks for is usually the one they are on or about to start.
watch(open, (isOpen) => {
  if (!isOpen) {
    return
  }

  query.value = ''
  void readPeriods()
  void nextTick(() => search.value?.focus())
})

async function readPeriods(): Promise<void> {
  pending.value = true
  failed.value = false

  try {
    const page = await fetchOnCallPeriodsPage(0, 50, '-startDateTime')

    periods.value = page.content
  } catch {
    // The palette keeps the Settings panes: a failed period read is one group gone, not the
    // surface gone. The reader can still reach every pane and reopen the palette later.
    periods.value = []
    failed.value = true
  } finally {
    pending.value = false
  }
}

const periodEntries = computed<QuickOpenEntry[]>(() =>
  periods.value.map((period) => ({
    key: `period-${period.id}`,
    label: `${formatDateTime(period.startDateTime)} – ${formatDateTime(period.endDateTime)}`,
    icon: 'periods',
    to: { name: 'period', params: { id: period.id } }
  }))
)

const entries = computed(() => {
  const needle = query.value.trim().toLowerCase()
  const matches = (entry: QuickOpenEntry): boolean =>
    needle === '' || entry.label.toLowerCase().includes(needle)

  return {
    settings: SETTINGS_PANES.filter(matches),
    periods: periodEntries.value.filter(matches)
  }
})

const isEmpty = computed(
  () => entries.value.settings.length === 0 && entries.value.periods.length === 0
)

function choose(entry: QuickOpenEntry): void {
  close()
  void router.push(entry.to)
}

/** `Enter` in the search field opens the first match, the way a palette is expected to answer. */
function chooseFirst(): void {
  const first = entries.value.settings[0] ?? entries.value.periods[0]

  if (first !== undefined) {
    choose(first)
  }
}
</script>

<template>
  <AppDialog
    v-model:open="open"
    title="Quick Open"
    size="compact"
  >
    <AppField
      label="Search"
      name="quick-open-search"
    >
      <input
        ref="search"
        v-model="query"
        type="text"
        autocomplete="off"
        spellcheck="false"
        data-test="quick-open-search"
        @keydown.enter.prevent="chooseFirst"
      >
    </AppField>

    <p
      v-if="pending"
      class="app-quick-open__status"
    >
      Loading…
    </p>

    <AppAlert
      v-else-if="failed"
      tone="err"
      title="The periods could not be read"
      description="Settings panes are still available."
    />

    <p
      v-else-if="isEmpty"
      class="app-quick-open__status"
    >
      Nothing matches “{{ query }}”.
    </p>

    <div
      v-else
      class="app-quick-open__groups"
    >
      <section
        v-if="entries.settings.length > 0"
        class="app-quick-open__group"
      >
        <h2 class="app-quick-open__heading">
          Settings
        </h2>
        <button
          v-for="entry in entries.settings"
          :key="entry.key"
          type="button"
          class="app-quick-open__item"
          @click="choose(entry)"
        >
          <AppIcon
            :name="entry.icon"
            class="app-quick-open__icon"
          />
          <span>{{ entry.label }}</span>
        </button>
      </section>

      <section
        v-if="entries.periods.length > 0"
        class="app-quick-open__group"
      >
        <h2 class="app-quick-open__heading">
          Periods
        </h2>
        <button
          v-for="entry in entries.periods"
          :key="entry.key"
          type="button"
          class="app-quick-open__item"
          @click="choose(entry)"
        >
          <AppIcon
            :name="entry.icon"
            class="app-quick-open__icon"
          />
          <span>{{ entry.label }}</span>
        </button>
      </section>
    </div>
  </AppDialog>
</template>
