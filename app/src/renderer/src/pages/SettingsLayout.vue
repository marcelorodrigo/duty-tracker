<script setup lang="ts">
import { useRoute, RouterLink, RouterView } from 'vue-router'

const route = useRoute()

const tabs = [
  { label: 'Profile', to: '/settings/profile' },
  { label: 'Allowance', to: '/settings/allowance' },
  { label: 'Calendar feed', to: '/settings/feed' },
  { label: 'Data', to: '/settings/data' }
]

function isActive(to: string): boolean {
  return route.path === to
}
</script>

<template>
  <UContainer>
    <div class="py-6">
      <h1 class="mb-6 text-2xl font-semibold">
        Settings
      </h1>

      <nav
        class="mb-6 flex gap-1 border-b border-default"
        aria-label="Settings"
      >
        <RouterLink
          v-for="tab in tabs"
          :key="tab.to"
          :to="tab.to"
          class="-mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors"
          :class="isActive(tab.to)
            ? 'border-primary text-primary'
            : 'text-muted hover:text-default border-transparent'"
        >
          {{ tab.label }}
        </RouterLink>
      </nav>

      <RouterView />
    </div>
  </UContainer>
</template>
