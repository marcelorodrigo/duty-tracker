import { defineMutation, useMutation } from '@pinia/colada'
import { api, call, reportFailure } from '~/api'

/**
 * The self-updater's one write (#507), as a mutation so a refusal is reported the way every other
 * write's is. There is no success toast: the main process quits and relaunches the new bundle, so the
 * window that would show it is gone.
 */
export const useRestartForUpdate = defineMutation(() => {
  return useMutation({
    mutation: () => call(() => api().update.restart()),
    onError: (error: unknown) => reportFailure(error, 'Could not restart to update')
  })
})
