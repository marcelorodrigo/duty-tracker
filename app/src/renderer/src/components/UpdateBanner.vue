<script setup lang="ts">
import { useUpdateReady } from '~/composables/useUpdateReady'

const { version, restarting, restart, dismiss } = useUpdateReady()
</script>

<template>
  <UAlert
    v-if="version !== null"
    color="primary"
    variant="subtle"
    icon="i-lucide-download"
    :title="`Duty Tracker ${version} is ready to install`"
    description="Restart when you are ready — you can finish what you are doing first."
    data-test="update-banner"
  >
    <template #actions>
      <UButton
        :loading="restarting"
        data-test="update-restart"
        @click="restart"
      >
        Restart to update
      </UButton>
      <UButton
        color="neutral"
        variant="ghost"
        data-test="update-dismiss"
        @click="dismiss"
      >
        Not now
      </UButton>
    </template>
  </UAlert>
</template>
