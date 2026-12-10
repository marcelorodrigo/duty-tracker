<script setup lang="ts">
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuTrigger } from '@ui-sdk/vue/menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/vue/tooltip'
import { nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppIcon from '~/components/AppIcon.vue'
import { useSidebar } from '~/composables/useSidebar'
import { SETTINGS_PANES } from '~/destinations'

/**
 * The sidebar footer's shortcut into Settings (#677): one 28 px ghost control under the update
 * notice that opens the four panes upward.
 *
 * It is a shortcut and nothing else — no update row, no version, no external link — so the list is
 * `SETTINGS_PANES`, read rather than restated. The menu part owns the pattern (arrows, typeahead,
 * `Escape`, outside press); this component owns the upward placement, the pane glyphs and current
 * marker, and the focus lifecycle the contract asks for.
 *
 * Focus is deliberate: the menu never returns focus to the trigger on the way to a pane, because a
 * keyboard reader would land on a footer button after the screen changed. `Escape` and an outside
 * press do come back, which is what the menu pattern promises.
 */
const route = useRoute()
const router = useRouter()
const sidebar = useSidebar()

const TRIGGER_ID = 'settings-menu-trigger'

const open = ref(false)
/** Suppresses the hover wash while the popup rises, so no item flashes under a resting cursor. */
const entering = ref(false)
/** Skips the exit animation: the anchor is about to leave the screen and must not float alone. */
const instant = ref(false)

function focusTrigger(): void {
  document.getElementById(TRIGGER_ID)?.focus({ preventScroll: true })
}

/**
 * Where focus lands on open: the pane the window is already on, so a reader who came to Settings does
 * not walk four rows to find the one that is current. Everywhere else the part's first item is right.
 */
function focusCurrentPane(): void {
  const current = SETTINGS_PANES.find((pane) => pane.name === route.name)

  if (current === undefined) {
    return
  }

  void nextTick(() => {
    document
      .querySelector<HTMLElement>(`[data-slot="menu-content"] [data-pane="${current.name}"]`)
      ?.focus({ preventScroll: true })
  })
}

function onOpenChange(value: boolean, details: { reason: string }): void {
  open.value = value

  if (value) {
    entering.value = true
    focusCurrentPane()

    return
  }

  entering.value = false

  // An item press navigates instead: focus settles at the destination rather than bouncing here.
  if (details.reason === 'escape-key' || details.reason === 'outside-press') {
    focusTrigger()
  }
}

function onOpenChangeComplete(value: boolean): void {
  if (value) {
    // The rise is done; a resting cursor is no longer mid-animation.
    entering.value = false

    return
  }

  instant.value = false
}

function onPointerMove(event: PointerEvent): void {
  if (entering.value && (event.movementX !== 0 || event.movementY !== 0)) {
    entering.value = false
  }
}

function choose(name: string): void {
  if (route.name === name) {
    return
  }

  void router.push({ name })
}

// Hiding the docked sidebar takes the trigger with it, so an open menu closes at once. A peek keeps
// the footer mounted and the menu open.
watch(sidebar.dockedVisible, (visible) => {
  if (visible || !open.value) {
    return
  }

  instant.value = true
  open.value = false
})
</script>

<template>
  <div class="app-shell__footer-menu">
    <Menu
      v-model:open="open"
      :modal="false"
      @open-change="onOpenChange"
      @open-change-complete="onOpenChangeComplete"
    >
      <Tooltip
        :delay="180"
        :disabled="open"
      >
        <TooltipTrigger>
          <template #render="{ props: tooltipProps }">
            <MenuTrigger
              :id="TRIGGER_ID"
              v-bind="tooltipProps"
              class="app-button app-button--ghost app-button--icon app-shell__footer-trigger"
              aria-label="Settings"
              data-test="settings-menu-trigger"
            >
              <AppIcon name="settings" />
            </MenuTrigger>
          </template>
        </TooltipTrigger>
        <TooltipContent
          class="app-tooltip"
          side="top"
          align="start"
          :side-offset="6"
        >
          Settings
        </TooltipContent>
      </Tooltip>

      <MenuContent
        :class="{ 'app-menu--instant': instant }"
        class="app-menu app-menu--corner"
        side="top"
        align="start"
        :side-offset="8"
        :collision-padding="8"
        final-focus="none"
        :data-entering="entering || undefined"
        @pointermove="onPointerMove"
      >
        <MenuItem
          v-for="pane in SETTINGS_PANES"
          :key="pane.name"
          :value="pane.name"
          :data-pane="pane.name"
          class="app-menu__item"
          :class="{ 'app-menu__item--current': route.name === pane.name }"
          :aria-current="route.name === pane.name ? 'true' : undefined"
          @select="choose(pane.name)"
        >
          <MenuItemIcon>
            <AppIcon :name="pane.icon" />
          </MenuItemIcon>
          {{ pane.label }}
        </MenuItem>
      </MenuContent>
    </Menu>
  </div>
</template>
