<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import AppSegmentedControl from '~/components/AppSegmentedControl.vue'

/**
 * `/settings` (#612): a destination with four panes, not a second sidebar. The segment control is
 * the only navigation — the same control the period workspace uses — and the routes survive
 * underneath it, so a leaky reload or a deep link lands on a pane rather than on a picker.
 *
 * The choices are panes, not screens: each has its own name and its own suite, and none has a
 * title of its own. `Settings` is the one heading the window shows.
 */
const PANES = [
  { value: 'profile', label: 'Profile', route: 'settings-profile' },
  { value: 'allowance', label: 'Allowance', route: 'settings-allowance' },
  { value: 'feed', label: 'Calendar feed', route: 'settings-feed' },
  { value: 'data', label: 'Data', route: 'settings-data' }
] as const

const route = useRoute()
const router = useRouter()

const ITEMS = PANES.map((pane) => ({ value: pane.value, label: pane.label }))

/** The pane the address names; the index redirect means a render always has one. */
const active = computed(
  () => PANES.find((pane) => pane.route === route.name)?.value ?? PANES[0].value
)

function choose(value: string): void {
  const pane = PANES.find((candidate) => candidate.value === value)

  if (pane !== undefined && pane.route !== route.name) {
    void router.push({ name: pane.route })
  }
}
</script>

<template>
  <div class="app-page app-settings">
    <header class="app-page__header">
      <h1 class="app-page__title">
        Settings
      </h1>
    </header>

    <AppSegmentedControl
      class="app-settings__nav"
      :items="ITEMS"
      :value="active"
      label="Settings"
      data-test="settings-panes"
      @change="choose"
    />

    <RouterView />
  </div>
</template>
