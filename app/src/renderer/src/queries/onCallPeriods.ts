import { useToast } from '@nuxt/ui/composables'
import { defineMutation, useMutation } from '@pinia/colada'
import type { OnCallPeriod, OnCallPeriodList } from '../../../contract/on-call-period'
import { api, call, reportFailure } from '~/api'

export function fetchOnCallPeriodsPage(page: number, size: number): Promise<OnCallPeriodList> {
  return call(() => api().onCallPeriods.list({ page, size }))
}

export const useDeleteOnCallPeriod = defineMutation(() => {
  const toast = useToast()

  return useMutation({
    mutation: (id: number) => call(() => api().onCallPeriods.delete({ id })),
    onSuccess: () => {
      toast.add({
        title: 'On-call period deleted',
        color: 'success',
        icon: 'i-lucide-check'
      })
    },
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to delete period')
  })
})

export interface CreateOnCallPeriodVars {
  /** `'YYYY-MM-DDTHH:MM'`, the store's precision. */
  startDateTime: string
  endDateTime: string
}

export const useCreateOnCallPeriod = defineMutation(() => {
  return useMutation({
    mutation: (vars: CreateOnCallPeriodVars) =>
      call(() => api().onCallPeriods.create(vars))
  })
})

export interface UpdateOnCallPeriodVars {
  id: number
  startDateTime: string
  endDateTime: string
}

export const useUpdateOnCallPeriod = defineMutation(() => {
  return useMutation({
    mutation: (vars: UpdateOnCallPeriodVars) =>
      call(() =>
        api().onCallPeriods.update({
          id: vars.id,
          startDateTime: vars.startDateTime,
          endDateTime: vars.endDateTime
        })
      )
  })
})

/** The detail read, used by screens that need one period rather than a page. */
export function fetchOnCallPeriod(id: number): Promise<OnCallPeriod> {
  return call(() => api().onCallPeriods.get({ id }))
}
