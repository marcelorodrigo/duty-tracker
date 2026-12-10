<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { SETTINGS_PANES } from '~/destinations'

/**
 * `/settings` (#612, #676): a destination of four panes whose navigation is the shell's sidebar, not
 * this document. The panes are `SETTINGS_PANES`, and the sidebar draws the same list, so a pane is
 * named in exactly one place.
 *
 * The workspace carries one `h1` — the pane's own name — because the sidebar already says Settings:
 * a second heading over the pane would be a tab strip floating in the document. The routes survive
 * underneath, so a reload or a deep link lands on a pane rather than on a picker.
 */
const route = useRoute()

/** The pane the address names; the index redirect means a render always has one. */
const title = computed(
  () => SETTINGS_PANES.find((pane) => pane.name === route.name)?.label ?? 'Settings'
)
</script>

<template>
  <div class="app-page">
    <header class="app-page__header">
      <h1 class="app-page__title">
        {{ title }}
      </h1>
    </header>

    <RouterView />
  </div>
</template>
