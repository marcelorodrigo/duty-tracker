<script setup lang="ts">
import engineerDark from '~/assets/engineer-dark.svg'
import engineerLight from '~/assets/engineer-light.svg'
</script>

<template>
  <span class="flex items-center gap-2 text-2xl font-semibold tracking-tight">
    <img
      :src="engineerLight"
      alt=""
      class="size-14 dark:hidden"
      aria-hidden="true"
    >
    <img
      :src="engineerDark"
      alt=""
      class="hidden size-14 dark:block"
      aria-hidden="true"
    >
    Duty Tracker
  </span>
</template>
