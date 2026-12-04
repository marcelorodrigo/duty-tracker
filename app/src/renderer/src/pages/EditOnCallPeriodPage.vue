<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import OnCallPeriodForm from '~/components/OnCallPeriodForm.vue'
import { useOnCallPeriod } from '~/composables/useOnCallPeriod'

/**
 * `/oncall/[id]/edit` (#500): reads the period — holidays included, so the form starts from the set
 * the store holds — and hands it to the shared form.
 */
const route = useRoute()
const periodId = computed(() => Number(route.params.id))

const { period, pending, error } = useOnCallPeriod(periodId)
</script>

<template>
  <UContainer>
    <div
      v-if="pending"
      class="flex justify-center py-16"
    >
      <UIcon
        name="i-lucide-loader-circle"
        class="text-muted animate-spin text-2xl"
      />
    </div>

    <UAlert
      v-else-if="error"
      color="error"
      icon="i-lucide-alert-circle"
      title="The period could not be read"
      :description="error.message"
    />

    <OnCallPeriodForm
      v-else-if="period"
      :key="period.id"
      mode="edit"
      :period="period"
    />
  </UContainer>
</template>
