<script setup lang="ts">
import { ICONS, type IconName, type IconSize } from '~/icons'

/**
 * The one icon in the app (#600). It draws a concept from the vocabulary, so an icon passed around
 * as a string — Nuxt UI's `i-lucide-*` names included — no longer compiles.
 *
 * Without a `label` the glyph is decoration and stays out of the accessibility tree; an icon-only
 * control names the act through `label`, and the wrapper renders the `img` role with it.
 */
withDefaults(defineProps<{ name: IconName; size?: IconSize; label?: string }>(), {
  size: 16,
  label: undefined
})
</script>

<template>
  <component
    :is="ICONS[name]"
    :size="size"
    :role="label === undefined ? undefined : 'img'"
    :aria-label="label"
    :aria-hidden="label === undefined ? 'true' : undefined"
  />
</template>
