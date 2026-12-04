<script setup lang="ts">
import type { OvertimeDayType } from '../../../contract/compensation-rate'
import AllowanceCell from '~/components/AllowanceCell.vue'
import type { PivotRow } from '~/utils/compensation'

/**
 * The allowance table (#503): one row per slot, one column per overtime day type — the pivot the
 * Nuxt screen had, so a slot's three percentages read side by side instead of in 72 separate rows.
 *
 * The cells are `AllowanceCell`s; this component is the frame and nothing else. A slot with only
 * some of its day types stays a row, and the missing cells offer the add form rather than an empty
 * gap, because a table that hid them would hide the work.
 */
defineProps<{
  rows: PivotRow[]
  save: (id: number, percentage: string) => Promise<void>
  add: (draft: {
    overtimeDayType: OvertimeDayType
    timeFrom: string
    timeTo: string
  }) => void
}>()
</script>

<template>
  <table
    class="w-full text-left text-sm"
    data-test="allowance-table"
  >
    <thead class="text-muted">
      <tr>
        <th class="py-1 font-medium">
          Time slot
        </th>
        <th class="py-1 font-medium">
          Monday to Friday
        </th>
        <th class="py-1 font-medium">
          Saturday
        </th>
        <th class="py-1 font-medium">
          Sunday / Holiday
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in rows"
        :key="row.timeFrom"
        class="border-t border-default"
        :data-test="`slot-${row.timeFrom}`"
      >
        <td class="py-1 tabular-nums">
          {{ row.slot }}
        </td>
        <td class="py-1">
          <AllowanceCell
            day-type="WEEKDAY"
            :time-from="row.timeFrom"
            :time-to="row.timeTo"
            :cell="row.weekday"
            :save="save"
            :add="add"
          />
        </td>
        <td class="py-1">
          <AllowanceCell
            day-type="SATURDAY"
            :time-from="row.timeFrom"
            :time-to="row.timeTo"
            :cell="row.saturday"
            :save="save"
            :add="add"
          />
        </td>
        <td class="py-1">
          <AllowanceCell
            day-type="SUNDAY_HOLIDAY"
            :time-from="row.timeFrom"
            :time-to="row.timeTo"
            :cell="row.sundayHoliday"
            :save="save"
            :add="add"
          />
        </td>
      </tr>
    </tbody>
  </table>
</template>
