<script setup lang="ts">
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'

/**
 * The one app-level notice the source list's footer reserves (#608, `docs/design/states.md`): a staged
 * update. The row is 44 px on every destination whether or not a build is waiting, so an update
 * arriving never moves the source list.
 *
 * The copy is the state vocabulary's — `1.4.0 ready`, `Not now`, `Restart` — and `Not now` is a
 * session dismissal, not a settings write: cache cleanup must not resurrect a notice someone put
 * away. The subscription lives in `App.vue`, above the first-run gate, so an update staged while the
 * wizard is up is not lost.
 */
withDefaults(defineProps<{ version: string | null; restarting?: boolean }>(), {
  restarting: false
})

const emit = defineEmits<{ restart: []; dismiss: [] }>()
</script>

<template>
  <div
    class="app-shell__footer"
    data-test="source-list-footer"
  >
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
          data-test="update-restart"
          @click="emit('restart')"
        >
          Restart
        </AppButton>
      </div>
    </div>

    <!-- The 64 px rail cannot hold the version, the dismissal and the action. The notice collapses
         to the action alone, named for a reader and a tooltip alike. -->
    <AppButton
      v-if="version !== null"
      class="app-update-notice__rail"
      size="compact"
      icon="update"
      aria-label="Restart to update"
      :loading="restarting"
      data-test="update-restart-rail"
      @click="emit('restart')"
    />
  </div>
</template>
