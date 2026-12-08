<script setup lang="ts">
/**
 * A word carrying one severity or state (#601). The tone is a name, never a colour: the classes in
 * `assets/css/app.css` pair the tone with its ink and wash, and the label is the word the reader
 * sees, so removing the colour leaves the screen readable.
 */
withDefaults(
  defineProps<{
    tone: 'ok' | 'attention' | 'err' | 'neutral'
    label?: string
  }>(),
  { label: undefined }
)
</script>

<template>
  <span
    class="app-badge"
    :data-tone="tone"
  >
    <slot>{{ label }}</slot>
  </span>
</template>
