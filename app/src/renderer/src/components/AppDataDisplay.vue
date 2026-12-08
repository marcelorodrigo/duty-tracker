<script setup lang="ts" generic="Row extends object">
import { computed, useSlots } from 'vue'
import type { DataDisplayColumn, DataDisplayRowKey, DataDisplayTotal } from '~/types/data-display'

/**
 * The designed table every list becomes (#604), from `docs/design/data-display.md`. It owns the
 * sticky opaque header, the fixed row height, the group heading, the hairline rules, truncation with
 * a tooltip (never wrapping), the hover wash, rows actions on hover and focus-within, right-aligned
 * tabular figures, the total row and the empty line. It does not own paging, virtualising or
 * filtering: a long list is the screen's.
 *
 * It stays a real table — `thead`/`tbody`/`tfoot`, `scope="col"`, no role overrides — because the
 * report's copy target and screen readers depend on it. A screen fills a cell through
 * `#cell-{key}` (scoped with the row and the cell's value) and the row's actions through
 * `#row-actions` (scoped with the row); everything else is the wrapper's.
 *
 * A cell with no value prints `—` rather than a blank box, because a blank cell reads as something
 * the calculation forgot. A row that carries a `group` string is a group heading across every
 * column: the report groups its standby lines by rate type that way, and it is the one second row
 * height in the system.
 */
const props = defineProps<{
  columns: DataDisplayColumn[]
  rows: Row[]
  rowKey: DataDisplayRowKey<Row>
  total?: DataDisplayTotal
  empty?: string
}>()

const slots = useSlots()

/** The actions column exists only when a screen gives the slot, and it is 44 px of its own. */
const hasActions = computed(() => Boolean(slots['row-actions']))
const columnCount = computed(() => props.columns.length + (hasActions.value ? 1 : 0))

/** The amount closes the display: the label spans every column before it, the actions stay last. */
const totalLabelSpan = computed(() => Math.max(props.columns.length - 1, 1))
const totalTrailingSpan = computed(() => (hasActions.value ? 1 : 0))

function valueOf(row: Row, key: string): unknown {
  return (row as Record<string, unknown>)[key]
}

/** A word on the row itself is a group heading, not a column value. */
function groupOf(row: Row): string | undefined {
  const group = (row as Record<string, unknown>).group

  return typeof group === 'string' && group.trim() !== '' ? group : undefined
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function textOf(value: unknown): string {
  return isBlank(value) ? '—' : String(value)
}

function keyOf(row: Row, index: number): string | number {
  const key =
    typeof props.rowKey === 'function'
      ? props.rowKey(row)
      : (row as Record<string, unknown>)[props.rowKey]

  return typeof key === 'string' || typeof key === 'number' ? key : index
}
</script>

<template>
  <table class="app-data-display">
    <colgroup>
      <col
        v-for="column in columns"
        :key="column.key"
        :style="column.width === undefined ? undefined : { width: `${column.width}px` }"
      >
      <col
        v-if="hasActions"
        class="app-data-display__actions-column"
      >
    </colgroup>
    <thead>
      <tr>
        <th
          v-for="column in columns"
          :key="column.key"
          scope="col"
          class="app-data-display__head"
          :class="{ 'app-data-display__head--figure': column.figure }"
          :data-align="column.align"
        >
          {{ column.label }}
        </th>
        <th
          v-if="hasActions"
          scope="col"
          class="app-data-display__head app-data-display__actions"
        >
          <span class="app-data-display__visually-hidden">Actions</span>
        </th>
      </tr>
    </thead>
    <tbody>
      <template
        v-for="(row, index) in rows"
        :key="keyOf(row, index)"
      >
        <tr
          v-if="groupOf(row)"
          class="app-data-display__group"
        >
          <th
            scope="colgroup"
            :colspan="columnCount"
          >
            {{ groupOf(row) }}
          </th>
        </tr>
        <tr
          v-else
          class="app-data-display__row"
        >
          <td
            v-for="column in columns"
            :key="column.key"
            class="app-data-display__cell"
            :class="{ 'app-data-display__cell--figure': column.figure }"
            :data-align="column.align"
          >
            <slot
              :name="`cell-${column.key}`"
              :row="row"
              :value="valueOf(row, column.key)"
            >
              <span
                v-if="isBlank(valueOf(row, column.key))"
                class="app-data-display__blank"
              >—</span>
              <span
                v-else
                class="app-data-display__text"
                :title="textOf(valueOf(row, column.key))"
              >{{ textOf(valueOf(row, column.key)) }}</span>
            </slot>
          </td>
          <td
            v-if="hasActions"
            class="app-data-display__actions"
          >
            <slot
              name="row-actions"
              :row="row"
            />
          </td>
        </tr>
      </template>
      <tr v-if="rows.length === 0 && empty">
        <td
          class="app-data-display__empty"
          :colspan="columnCount"
        >
          {{ empty }}
        </td>
      </tr>
    </tbody>
    <tfoot v-if="total">
      <tr>
        <td
          class="app-data-display__total-label"
          :colspan="totalLabelSpan"
        >
          {{ total.label }}
        </td>
        <td class="app-data-display__total-amount">
          {{ total.amount }}
        </td>
        <td
          v-if="totalTrailingSpan > 0"
          :colspan="totalTrailingSpan"
        />
      </tr>
    </tfoot>
  </table>
</template>
