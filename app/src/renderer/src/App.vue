<script setup lang="ts">
import { en_gb } from '@nuxt/ui/locale'
import { RouterLink, RouterView } from 'vue-router'
import AppLogo from '~/components/AppLogo.vue'
</script>

<template>
  <UApp :locale="en_gb">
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
      <RouterView />
    </UMain>
  </UApp>
</template>
