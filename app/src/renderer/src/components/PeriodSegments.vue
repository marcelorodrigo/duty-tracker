<script setup lang="ts">
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem
} from '@ui-sdk/vue/segmented-control'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

/**
 * The workspace's only navigation (`docs/design/screens.md` § The period workspace): one segment
 * control with three choices, not three links and not a second sidebar.
 *
 * The choices are the child routes, so the address a segment is on survives a reload and a deep
 * link. `period` is the empty-path child, which is why it is spelled as a name here rather than as
 * a path of its own.
 */
const route = useRoute()
const router = useRouter()

const SEGMENTS = [
  { value: 'period', label: 'Incidents' },
  { value: 'period-earnings', label: 'Earnings' },
  { value: 'period-report', label: 'Report' }
] as const

type SegmentName = (typeof SEGMENTS)[number]['value']

const selected = computed<SegmentName>(() => {
  switch (route.name) {
    case 'period-earnings':
      return 'period-earnings'
    case 'period-report':
      return 'period-report'
    default:
      return 'period'
  }
})

function select(value: string | null): void {
  if (value === null || value === selected.value) {
    return
  }

  void router.push({ name: value, params: { id: route.params.id } })
}
</script>

<template>
  <SegmentedControl
    class="app-segments"
    aria-label="The period’s segments"
    :value="selected"
    @value-change="select"
  >
    <SegmentedControlIndicator />
    <SegmentedControlItem
      v-for="segment in SEGMENTS"
      :key="segment.value"
      :value="segment.value"
    >
      {{ segment.label }}
    </SegmentedControlItem>
  </SegmentedControl>
</template>
