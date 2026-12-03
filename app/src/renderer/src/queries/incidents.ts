import { useToast } from '@nuxt/ui/composables'
import { defineMutation, useMutation, useQueryCache } from '@pinia/colada'
import type {
  Incident,
  IncidentEdit,
  IncidentList,
  IncidentLogInput
} from '../../../contract/incident'
import { api, call, reportFailure } from '~/api'
import { QUERY_KEYS } from '~/queries/keys'

export function fetchIncidentsPage(
  onCallPeriodId: number,
  page: number,
  size: number
): Promise<IncidentList> {
  return call(() => api().incidents.list({ onCallPeriodId, page, size }))
}

/** One incident, for a screen that shows an incident it did not read from a page. */
export function fetchIncident(id: number): Promise<Incident> {
  return call(() => api().incidents.get({ id }))
}

export const useCreateIncident = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  return useMutation({
    mutation: (request: IncidentLogInput) => call(() => api().incidents.log(request)),
    onSuccess: (_incident: Incident, request: IncidentLogInput) => {
      toast.add({
        title: 'Incident logged',
        color: 'success',
        icon: 'i-lucide-check'
      })

      void queryCache.invalidateQueries({
        key: QUERY_KEYS.incidents.byPeriod(request.onCallPeriodId),
        exact: true
      })
    },
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to log incident')
  })
})

export interface UpdateIncidentVars {
  request: IncidentEdit
  onCallPeriodId: number
}

export const useUpdateIncident = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  return useMutation({
    mutation: (vars: UpdateIncidentVars) => call(() => api().incidents.update(vars.request)),
    onSuccess: (_incident: Incident, vars: UpdateIncidentVars) => {
      toast.add({
        title: 'Incident updated',
        color: 'success',
        icon: 'i-lucide-check'
      })

      void queryCache.invalidateQueries({
        key: QUERY_KEYS.incidents.byPeriod(vars.onCallPeriodId),
        exact: true
      })
    },
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to update incident')
  })
})

export interface DeleteIncidentVars {
  id: number
  onCallPeriodId: number
}

export const useDeleteIncident = defineMutation(() => {
  const toast = useToast()
  const queryCache = useQueryCache()

  return useMutation({
    mutation: (vars: DeleteIncidentVars) => call(() => api().incidents.delete({ id: vars.id })),
    onSuccess: (_data: void, vars: DeleteIncidentVars) => {
      toast.add({
        title: 'Incident deleted',
        color: 'success',
        icon: 'i-lucide-check'
      })

      void queryCache.invalidateQueries({
        key: QUERY_KEYS.incidents.byPeriod(vars.onCallPeriodId),
        exact: true
      })
    },
    onError: (error: unknown) => reportFailure(toast, error, 'Failed to delete incident')
  })
})
