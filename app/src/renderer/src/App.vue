<script setup lang="ts">
import { RouterView, useRouter } from 'vue-router'
import AppLogo from '~/components/AppLogo.vue'
import PeriodSheet from '~/components/PeriodSheet.vue'
import QuickOpenSheet from '~/components/QuickOpenSheet.vue'
import SetupGate from '~/components/SetupGate.vue'
import SourceList from '~/components/SourceList.vue'
import ToastRegion from '~/components/ToastRegion.vue'
import UpdateNotice from '~/components/UpdateNotice.vue'
import { useAppCommands } from '~/composables/useAppCommands'
import { useUpdateReady } from '~/composables/useUpdateReady'

// The tray and the application menu reach the window as commands (#506); this is where the shell
// subscribes, once, for as long as it is mounted.
useAppCommands(useRouter())

// Above the gate on purpose: the update subscription must exist while the first-run wizard is up, or
// a build staged before the shell mounted would never be announced (#507). Only the notice itself is
// drawn in the shell.
const { version, restarting, restart, dismiss } = useUpdateReady()
</script>

<template>
  <!-- The shell never mounts under the wizard (#504): the first run takes the whole window. -->
  <SetupGate>
    <!-- The window's frame (#608): an empty native title-bar band over a source list and one
         workspace. Every control here is the renderer's; the traffic lights are AppKit's. -->
    <div class="app-shell">
      <!-- One height, two places: this row is `--titlebar-height`, the same constant main passes to
           `titleBarOverlay.height`, and the only drag region in the window. -->
      <div
        class="app-shell__band"
        data-test="titlebar-band"
        aria-hidden="true"
      />

      <div class="app-shell__sidebar">
        <div class="app-shell__lockup">
          <AppLogo />
        </div>

        <SourceList />

        <UpdateNotice
          :version="version"
          :restarting="restarting"
          @restart="restart"
          @dismiss="dismiss"
        />
      </div>

      <main class="app-shell__workspace">
        <RouterView />
      </main>
    </div>
  </SetupGate>

  <!-- The period sheet (#609), mounted once: the workspace's `?edit` flag and `New period` both
       open the same surface, so it cannot belong to either route. -->
  <PeriodSheet />

  <!-- Quick Open (#614): the `⌘K` command opens this and nothing else owns it. -->
  <QuickOpenSheet />

  <!-- The window's one toast surface (#605), mounted once so a failure outlives the sheet or the
       route that produced it — and the wizard, which shares the window. -->
  <ToastRegion />
</template>
