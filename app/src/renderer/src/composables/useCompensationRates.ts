import { useQuery } from '@pinia/colada'
import { computed } from 'vue'
import { rethrowFieldFailure } from '~/api'
import { compensationRatesQuery, useUpdateCompensationRate } from '~/queries/compensationRates'
import { buildPivotRows, type PivotRow } from '~/utils/compensation'

export function useCompensationRates() {
  const {
    state: ratesState,
    data,
    asyncStatus
  } = useQuery(() => ({ ...compensationRatesQuery }))

  const pivotRows = computed<PivotRow[]>(() => {
    if (!data.value?.content) {
      return []
    }

    return buildPivotRows(data.value.content)
  })

  const pending = computed(() => asyncStatus.value === 'loading')
  const error = computed(() => (ratesState.value.error as Error | null) ?? null)

  const { mutateAsync } = useUpdateCompensationRate()

  async function updateRate(id: number, percentage: string): Promise<void> {
    const rates = data.value?.content

    if (!rates) {
      return
    }

    const target = rates.find((rate) => rate.id === id)

    if (!target) {
      return
    }

    try {
      await mutateAsync({ id, percentage, label: target.label })
    } catch (error) {
      // The percentage is the form's input: a failure that names the field is rethrown with its
      // details.
      // Every other refusal was toasted when the mutation settled.
      rethrowFieldFailure(error)
    }
  }

  return { data, pivotRows, pending, error, updateRate }
}
