<script setup lang="ts">
import { TimeInput } from '@ui-sdk/vue/time-input'

/**
 * The app's one time entrance: ui-sdk's `TimeInput` at minute granularity on a 24-hour clock,
 * writing the stored `HH:MM` text. The period and incident fields' time half and every Settings
 * time (`Working hours`, the allowance slots) enter through here, so the locale, the clock and
 * the granularity are this wrapper's decision and never a screen's.
 *
 * The model is text — an empty string is no time yet, never a midnight invented for it — so no
 * date library is imported and no machine zone can move a value.
 */
defineProps<{
  id?: string
  name?: string
  required?: boolean
  disabled?: boolean
}>()

const model = defineModel<string>({ required: true })

function onValue(value: string | null): void {
  model.value = value ?? ''
}
</script>

<template>
  <TimeInput
    :id="id"
    :name="name"
    :value="model === '' ? null : model"
    granularity="minute"
    :hour-cycle="24"
    locale="en-GB"
    :required="required"
    :disabled="disabled"
    @update:value="onValue"
  />
</template>
