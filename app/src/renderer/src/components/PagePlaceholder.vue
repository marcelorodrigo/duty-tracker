<script setup lang="ts">
/**
 * The shell of a screen whose own ticket has not landed yet. It exists so the route is real and
 * navigable now; the screen tickets replace the body and delete this component when the last one
 * arrives.
 */
defineProps<{
  title: string
  note: string
}>()
</script>

<template>
  <UContainer>
    <div class="py-6">
      <h1 class="text-2xl font-semibold">
        {{ title }}
      </h1>
      <p class="text-muted mt-2 text-sm">
        {{ note }}
      </p>
    </div>
  </UContainer>
</template>
