import { defineMutation, useMutation, useQueryCache } from '@pinia/colada'
import type { LegacyImportInput, LegacyImportResult } from '../../../contract/legacy-export'
import { api, call } from '~/api'
import { invalidateStoreReads } from '~/queries/invalidate'

/**
 * The import (#498) as the two screens that offer it drive it: the first-run wizard and the data
 * screen. It writes all five tables, so a landed import marks every cached read stale.
 *
 * A refusal is not toasted here, unlike every other write: the import's outcome — what arrived, or why
 * nothing did — is the screen's subject, and the panel prints it where the file was chosen. The three
 * refusals carry the offending rows in `details`, so `reportFailure` would have kept quiet anyway.
 */
export const useImportLegacyExport = defineMutation(() => {
  const queryCache = useQueryCache()

  return useMutation({
    mutation: (input: LegacyImportInput) =>
      call<LegacyImportResult>(() => api().migration.import(input)),
    onSuccess: () => {
      invalidateStoreReads(queryCache)
    }
  })
})
