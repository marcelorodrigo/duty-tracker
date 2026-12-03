<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import PagePlaceholder from '~/components/PagePlaceholder.vue'

/**
 * `oncall/[id].vue`: today's detail page renders its child screens inside itself, and its own body
 * only when no child is matched. The placeholder keeps that shape until #500/#501 fill it in.
 */
const route = useRoute()
// The parent record's own name: a child match (`oncall-edit`, `oncall-earnings`, …) is a different
// name, and a trailing slash does not change the answer.
const showsDetail = computed(() => route.name === 'oncall-detail')
</script>

<template>
  <PagePlaceholder
    v-if="showsDetail"
    title="On-call period"
    note="The period detail and its incidents arrive with #500 and #501."
  />
  <RouterView />
</template>
