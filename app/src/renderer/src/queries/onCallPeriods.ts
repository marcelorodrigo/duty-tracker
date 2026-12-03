import { useToast } from '@nuxt/ui/composables'
import { defineMutation, useMutation } from '@pinia/colada'
import type { OnCallPeriodList } from '../../../contract/on-call-period'
import type { OperationInput } from '../../../contract/operations'
import { api, call, reportFailure, reportSuccess } from '~/api'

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

/** `'YYYY-MM-DDTHH:MM'` at the store's precision, as the operation's schema requires. */
export type CreateOnCallPeriodVars = OperationInput<'onCallPeriods:create'>

export const useCreateOnCallPeriod = defineMutation(() => {
  const toast = useToast()

  return useMutation({
    mutation: (vars: CreateOnCallPeriodVars) =>
      call(() => api().onCallPeriods.create(vars)),
    onSuccess: () => reportSuccess(toast, 'On-call period created'),
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to create period')
  })
})

export type UpdateOnCallPeriodVars = OperationInput<'onCallPeriods:update'>

export const useUpdateOnCallPeriod = defineMutation(() => {
  const toast = useToast()

  return useMutation({
    mutation: (vars: UpdateOnCallPeriodVars) =>
      call(() =>
        api().onCallPeriods.update({
          id: vars.id,
          startDateTime: vars.startDateTime,
          endDateTime: vars.endDateTime
        })
      ),
    onSuccess: () => reportSuccess(toast, 'On-call period updated'),
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to update period')
  })
})
