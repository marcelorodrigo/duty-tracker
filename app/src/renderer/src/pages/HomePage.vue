<script setup lang="ts">
const title = 'Duty Tracker'
</script>

<template>
  <div class="mx-auto flex max-w-2xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      {{ title }}
    </h1>
    <p class="text-muted">
      On-call periods, incidents and the report for HR land here.
    </p>
    <UButton
      class="self-start"
      icon="i-lucide-plus"
      label="New period"
    />
  </div>
</template>
