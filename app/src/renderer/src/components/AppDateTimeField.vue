<script setup lang="ts">
import { DateInput } from '@ui-sdk/vue/date-input'
import { TimeInput } from '@ui-sdk/vue/time-input'
import { computed, nextTick, ref, useId, watch } from 'vue'
import AppField from '~/components/AppField.vue'

/**
 * The app's one date and time field (#603): a date control at day granularity beside a time
 * control at minute granularity, joined into the stored `YYYY-MM-DDTHH:MM` Amsterdam wall clock.
 * The calendar popup cannot carry time, and one date plus one time is what the reader types.
 *
 * The model is text — `date` + `T` + `time` — so no date library is imported and no machine zone
 * can move a value into another day. A change to either half keeps the other half already set.
 * `granularity="day"` drops the time half for a day alone (the holiday list, #613); the model is
 * then the stored `YYYY-MM-DD`.
 *
 * The locale and the clock are this wrapper's decision, never props: `en-GB` puts the day first
 * and a 24-hour clock matches the `HH:MM` the store keeps. The label, the description and the
 * inline error are the field wrapper's, so a screen never composes a field part itself.
 */
const props = defineProps<{
  label: string
  description?: string
  invalid?: boolean
  required?: boolean
  disabled?: boolean
  granularity?: 'day' | 'minute'
}>()

const dayOnly = computed(() => props.granularity === 'day')

const model = defineModel<string>({ required: true })

const name = useId()
const dateId = `${name}-date`
const timeId = `${name}-time`

const date = ref<string | null>(null)
const time = ref<string | null>(null)

/** The wall clock this wrapper last published, so its own echo does not reset a half-typed pair. */
let published: string | undefined

const WALL_CLOCK = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/
const DAY = /^(\d{4}-\d{2}-\d{2})$/

function halvesOf(value: string | null | undefined) {
  if (dayOnly.value) {
    return { date: DAY.exec(value ?? '')?.[1] ?? null, time: null }
  }

  const match = WALL_CLOCK.exec(value ?? '')

  return { date: match?.[1] ?? null, time: match?.[2] ?? null }
}

watch(
  model,
  (value) => {
    if (value === published) {
      return
    }

    const halves = halvesOf(value)

    date.value = halves.date
    time.value = halves.time
  },
  { immediate: true }
)

function publish() {
  let value = ''

  if (dayOnly.value) {
    value = date.value ?? ''
  } else if (date.value && time.value) {
    value = `${date.value}T${time.value}`
  }

  published = value
  model.value = value

  // The echo of this write arrives before the next tick; after it, a later external write to the
  // same text — a form reset to empty, say — has to be believed again.
  void nextTick(() => {
    if (published === value) {
      published = undefined
    }
  })
}

function select(half: 'date' | 'time', value: string | null) {
  if (half === 'date') {
    date.value = value
  } else {
    time.value = value
  }

  publish()
}
</script>

<template>
  <AppField
    :name="name"
    :label="props.label"
    :description="props.description"
    :invalid="props.invalid"
    :disabled="props.disabled"
  >
    <div class="app-datetime">
      <DateInput
        :id="dateId"
        :name="dateId"
        class="app-datetime__date"
        :value="date"
        granularity="day"
        locale="en-GB"
        :required="props.required"
        :disabled="props.disabled"
        @update:value="select('date', $event)"
      />
      <TimeInput
        v-if="!dayOnly"
        :id="timeId"
        :name="timeId"
        class="app-datetime__time"
        :value="time"
        granularity="minute"
        :hour-cycle="24"
        locale="en-GB"
        :required="props.required"
        :disabled="props.disabled"
        @update:value="select('time', $event)"
      />
    </div>
    <template
      v-if="$slots.error"
      #error
    >
      <slot name="error" />
    </template>
  </AppField>
</template>
