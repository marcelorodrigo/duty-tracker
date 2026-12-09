<script setup lang="ts">
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'

/**
 * The one app-level notice the source list's footer reserves (#608, `docs/design/states.md`): a staged
 * update. The row is 44 px on every destination whether or not a build is waiting, so an update
 * arriving never moves the source list.
 *
 * The copy is the state vocabulary's — `1.4.0 ready`, `Not now`, `Restart`, and `Restarting…` while
 * the swap starts — and `Not now` is a session dismissal, not a settings write: cache cleanup must
 * not resurrect a notice someone put away. The subscription lives in `App.vue`, above the first-run
 * gate, so an update staged while the wizard is up is not lost.
 *
 * The 64 px rail cannot hold the glyph, the version and two words, so it shows the action alone: the
 * vocabulary's update glyph as an icon-only control named `Restart to update`.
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
          :disabled="restarting"
          data-test="update-restart"
          @click="emit('restart')"
        >
          {{ restarting ? 'Restarting…' : 'Restart' }}
        </AppButton>
      </div>
    </div>

    <AppButton
      v-if="version !== null"
      class="app-update-notice__rail"
      size="compact"
      icon="update"
      aria-label="Restart to update"
      :loading="restarting"
      :disabled="restarting"
      data-test="update-restart-rail"
      @click="emit('restart')"
    />
  </div>
</template>
