<script setup lang="ts">
import { en_gb } from '@nuxt/ui/locale'
import { RouterLink, RouterView, useRouter } from 'vue-router'
import AppLogo from '~/components/AppLogo.vue'
import SetupGate from '~/components/SetupGate.vue'
import UpdateBanner from '~/components/UpdateBanner.vue'
import { useAppCommands } from '~/composables/useAppCommands'

// The tray and the application menu reach the window as commands (#506); this is where the shell
// subscribes, once, for as long as it is mounted.
useAppCommands(useRouter())
</script>

<template>
  <UApp :locale="en_gb">
    <!-- The first run decides between the wizard and the shell (#504); the header is inside the gate
         so a wizard is not framed by navigation into an app that is not set up yet. -->
    <SetupGate>
      <UHeader>
        <template #left>
          <RouterLink to="/">
            <AppLogo />
          </RouterLink>
        </template>

        <template #right>
          <UButton
            to="/settings"
            icon="i-lucide-settings"
            color="neutral"
            variant="ghost"
            aria-label="Settings"
          />
          <UColorModeButton />
        </template>
      </UHeader>

      <UMain>
        <!-- A staged update waits here without blocking the screen: restarting is the user's call
             (#507). -->
        <UpdateBanner />
        <RouterView />
      </UMain>
    </SetupGate>
  </UApp>
</template>
