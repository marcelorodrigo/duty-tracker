<script setup lang="ts">
import { Popover, PopoverContent, PopoverTrigger } from '@ui-sdk/vue/popover'
import { TimeInput } from '@ui-sdk/vue/time-input'
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from '~/components/AppIcon.vue'

/**
 * The app's one time entrance: ui-sdk's `TimeInput` at minute granularity on a 24-hour clock,
 * writing the stored `HH:MM` text. The period and incident fields' time half and every Settings
 * time (`Working hours`, the allowance slots) enter through here, so the locale, the clock and
 * the granularity are this wrapper's decision and never a screen's.
 *
 * The model is text — an empty string is no time yet, never a midnight invented for it — so no
 * date library is imported and no machine zone can move a value.
 *
 * The clock trigger opens a 24-hour hour/minute popover, the part having no picker of its
 * own. It publishes only a whole chosen time; closing halfway changes nothing.
 */
const props = defineProps<{
  id?: string
  name?: string
  required?: boolean
  disabled?: boolean
}>()

const model = defineModel<string>({ required: true })

function onValue(value: string | null): void {
  model.value = value ?? ''
}

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const MINUTES = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))

const open = ref(false)
const timeRoot = ref<HTMLElement | null>(null)

const hour = computed(() => model.value.slice(0, 2) || null)
const minute = computed(() => model.value.slice(3, 5) || null)

/** The halves picked in this opening of the popover, until they make a whole time. */
const pickedHour = ref<string | null>(null)
const pickedMinute = ref<string | null>(null)
const shownHour = computed(() => pickedHour.value ?? hour.value)
const shownMinute = computed(() => pickedMinute.value ?? minute.value)

function pickHour(value: string): void {
  pickedHour.value = value

  if (pickedMinute.value !== null) {
    publish(value, pickedMinute.value)
  } else {
    focusOption('Minute', shownMinute.value ?? '00')
  }
}

function pickMinute(value: string): void {
  pickedMinute.value = value

  const chosenHour = pickedHour.value ?? hour.value

  if (chosenHour !== null) {
    publish(chosenHour, value)
  } else {
    focusOption('Hour', shownHour.value ?? '00')
  }
}

/** The two columns the popover draws: hours beside minutes, each marking its shown choice. */
const columns = computed(() => [
  { label: 'Hour', options: HOURS, shown: shownHour.value, pick: pickHour },
  { label: 'Minute', options: MINUTES, shown: shownMinute.value, pick: pickMinute }
])

function publish(pickedHourValue: string, pickedMinuteValue: string): void {
  model.value = `${pickedHourValue}:${pickedMinuteValue}`
  open.value = false
}

/** Bring the column's current choice into view and onto the keyboard's doorstep. */
function focusOption(label: string, value: string): void {
  void nextTick(() => {
    const option = timeRoot.value?.querySelector<HTMLElement>(
      `[aria-label="${label}"] [data-value="${value}"]`
    )

    option?.scrollIntoView?.({ block: 'center' })
    option?.focus()
  })
}

watch(open, (isOpen) => {
  if (isOpen) {
    pickedHour.value = null
    pickedMinute.value = null
    focusOption('Hour', hour.value ?? '00')
  }
})
</script>

<template>
  <div
    ref="timeRoot"
    class="app-time"
  >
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

    <Popover v-model:open="open">
      <PopoverTrigger
        class="app-button app-button--ghost app-button--icon app-time__trigger"
        :disabled="props.disabled"
        :aria-label="model === '' ? 'Choose a time' : `Choose a time, currently ${model}`"
      >
        <AppIcon name="clock" />
      </PopoverTrigger>

      <PopoverContent
        class="app-time-picker"
        side="bottom"
        align="start"
        :side-offset="6"
        :collision-padding="8"
        aria-label="Choose a time"
      >
        <div
          v-for="column in columns"
          :key="column.label"
          class="app-time-picker__group"
        >
          <p class="app-time-picker__heading">
            {{ column.label }}
          </p>
          <div
            class="app-time-picker__column"
            role="group"
            :aria-label="column.label"
          >
            <button
              v-for="value in column.options"
              :key="value"
              type="button"
              class="app-time-picker__option"
              :data-value="value"
              :data-selected="value === column.shown || undefined"
              :aria-pressed="value === column.shown"
              @click="column.pick(value)"
            >
              {{ value }}
            </button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  </div>
</template>
