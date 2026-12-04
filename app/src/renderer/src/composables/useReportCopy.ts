import { computed } from 'vue'
import type { OnCallPeriodReport } from '../../../contract/report'
import { rethrowFieldFailure } from '~/api'
import { useWriteClipboard } from '~/queries/clipboard'
import { myhrSheet } from '~/utils/myhr'

/**
 * The report screen's copy (#502): the MyHR sheet of the report on screen, on the clipboard.
 *
 * The sheet's text is built here rather than in the page so the page stays a rendering of the
 * answer, and the failure rule is the app's usual one — the mutation toasted whatever it could say,
 * so a wrapper that catches it rethrows only a failure that names a field, which a clipboard write
 * cannot produce.
 */
export function useReportCopy() {
  const { mutateAsync: writeClipboard, isLoading } = useWriteClipboard()

  async function copy(report: OnCallPeriodReport): Promise<void> {
    try {
      await writeClipboard(myhrSheet(report))
    } catch (error) {
      rethrowFieldFailure(error)
    }
  }

  return { copy, pending: computed(() => isLoading.value) }
}
