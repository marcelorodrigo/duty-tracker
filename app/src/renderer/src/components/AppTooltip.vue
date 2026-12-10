<script setup lang="ts">
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/vue/tooltip'

defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    label: string
    delay?: number
    disabled?: boolean
    side?: 'top' | 'bottom' | 'left' | 'right'
  }>(),
  { delay: 1000, disabled: false, side: 'bottom' }
)
</script>

<template>
  <Tooltip
    :delay="delay"
    :disabled="disabled"
  >
    <TooltipTrigger v-bind="$attrs">
      <slot />
    </TooltipTrigger>
    <TooltipContent
      class="app-tooltip"
      :side="side"
      align="start"
      :side-offset="6"
    >
      {{ label }}
    </TooltipContent>
  </Tooltip>
</template>
