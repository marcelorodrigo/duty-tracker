import { useQuery } from '@pinia/colada'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { calendarFeedPreviewQuery } from '~/queries/calendarFeed'

export function useCalendarFeed(enabled: MaybeRefOrGetter<boolean> = true) {
  const {
    state: previewState,
    data: preview,
    asyncStatus,
    refetch: fetchPreview
  } = useQuery(() => ({
    ...calendarFeedPreviewQuery,
    enabled: toValue(enabled)
  }))

  const pending = computed(() => asyncStatus.value === 'loading')
  const error = computed(() => previewState.value.error as Error | null)

  return { preview, pending, error, fetchPreview }
}
