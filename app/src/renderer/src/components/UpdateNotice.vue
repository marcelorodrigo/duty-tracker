<script setup lang="ts">
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'

/**
 * The one app-level notice (#608): a staged update, floated at the window's top right below the
 * title-bar band. It lived in the source list's footer until the column proved too narrow for
 * the glyph, the version and the two words together — the Restart button clipped at the
 * column's edge — so the sidebar keeps only the navigation and the Settings shortcut.
 *
 * The copy is the state vocabulary's — `1.4.0 ready`, `Not now`, `Restart`, and `Restarting…` while
 * the swap starts — and `Not now` is a session dismissal, not a settings write: cache cleanup must
 * not resurrect a notice someone put away. The subscription lives in `App.vue`, above the first-run
 * gate, so an update staged while the wizard is up is not lost.
 */
withDefaults(defineProps<{ version: string | null; restarting?: boolean }>(), {
  restarting: false
})

const emit = defineEmits<{ restart: []; dismiss: [] }>()
</script>

<template>
  <div
    v-if="version !== null"
    class="app-update-notice"
    data-test="update-notice"
  >
    <AppIcon
      name="update"
      class="app-update-notice__icon"
    />
    <p class="app-update-notice__label">
      {{ version }} ready
    </p>
    <div class="app-update-notice__actions">
      <AppButton
        size="compact"
        variant="ghost"
        data-test="update-dismiss"
        @click="emit('dismiss')"
      >
        Not now
      </AppButton>
      <AppButton
        size="compact"
        :loading="restarting"
        :disabled="restarting"
        data-test="update-restart"
        @click="emit('restart')"
      >
        {{ restarting ? 'Restarting…' : 'Restart' }}
      </AppButton>
    </div>
  </div>
</template>
