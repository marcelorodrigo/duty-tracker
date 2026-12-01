<script setup lang="ts">
import { en_gb } from '@nuxt/ui/locale'
import { RouterView } from 'vue-router'
</script>

<template>
  <UApp :locale="en_gb">
    <RouterView />
  </UApp>
</template>
