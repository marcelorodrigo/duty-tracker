<script setup lang="ts">
import Decimal from 'decimal.js'
import { computed, ref } from 'vue'
import type { OvertimeDayType } from '../../../contract/compensation-rate'
import { messageForError } from '~/api'
import { percentageLabel, ratePercentage, type DayTypeCell } from '~/utils/compensation'

/**
 * One cell of the allowance table (#503): the percentage the table edits, or the add affordance when
 * the table has no row for this day type in this slot.
 *
 * The edit is an explicit state machine — `idle`, `editing`, `saving` — rather than the Nuxt cell's
 * four flags, which could cancel or double-trigger a save when blur and a key arrived together
 * (#189). Enter, Tab and blur all call the same `commit`, which only runs from `editing`, so one
 * value is written once; Escape and blur after it leave nothing to commit. A refused save keeps the
 * input open on the value that was refused, so a correction is a correction and not a retype.
 */
const props = defineProps<{
  dayType: OvertimeDayType
  /** `'HH:mm'`, the slot this cell belongs to. */
  timeFrom: string
  timeTo: string
  /** `null` when the table has no row for this day type in this slot. */
  cell: DayTypeCell | null
  save: (id: number, percentage: string) => Promise<void>
  add: (draft: {
    overtimeDayType: OvertimeDayType
    timeFrom: string
    timeTo: string
  }) => void
}>()

type EditState = 'idle' | 'editing' | 'saving'

const DECIMAL = /^\d+(?:\.\d+)?$/
const MAX_PERCENTAGE = new Decimal(100)

const state = ref<EditState>('idle')
const draft = ref('')
const complaint = ref<string | null>(null)

const shown = computed(() =>
  props.cell === null ? '' : `${percentageLabel(props.cell.percentage)}%`
)

function start(): void {
  if (props.cell === null || state.value !== 'idle') {
    return
  }

  draft.value = percentageLabel(props.cell.percentage)
  complaint.value = null
  state.value = 'editing'
}

async function commit(): Promise<void> {
  if (state.value !== 'editing' || props.cell === null) {
    return
  }

  const text = draft.value.trim()

  if (!DECIMAL.test(text) || new Decimal(text).greaterThan(MAX_PERCENTAGE)) {
    complaint.value = 'Enter a percentage between 0 and 100.'

    return
  }

  const percentage = ratePercentage(text)

  // The value the table already holds is not a write: closing the input is the whole answer.
  if (percentage === ratePercentage(props.cell.percentage)) {
    state.value = 'idle'

    return
  }

  state.value = 'saving'

  try {
    await props.save(props.cell.id, percentage)
    state.value = 'idle'
  } catch (error) {
    complaint.value = messageForError(error)
    state.value = 'editing'
  }
}

function cancel(): void {
  if (state.value === 'saving') {
    return
  }

  state.value = 'idle'
  complaint.value = null
}
</script>

<template>
  <div class="min-w-24">
    <UButton
      v-if="cell === null"
      size="xs"
      variant="ghost"
      color="neutral"
      :data-test="`add-${dayType}-${timeFrom}`"
      @click="add({ overtimeDayType: dayType, timeFrom, timeTo })"
    >
      Add
    </UButton>

    <UInput
      v-else-if="state !== 'idle'"
      v-model="draft"
      size="xs"
      inputmode="decimal"
      autofocus
      class="w-20"
      :disabled="state === 'saving'"
      :data-test="`edit-${cell.id}`"
      @keyup.enter="commit"
      @keydown.esc="cancel"
      @blur="commit"
    />

    <button
      v-else
      type="button"
      class="hover:bg-elevated w-full cursor-pointer rounded px-2 py-1 text-left transition-colors"
      :data-test="`cell-${cell.id}`"
      @click="start"
    >
      {{ shown }}
    </button>

    <p
      v-if="complaint !== null"
      class="text-error mt-1 text-xs"
      :data-test="`cell-error-${cell?.id ?? dayType}`"
    >
      {{ complaint }}
    </p>
  </div>
</template>
