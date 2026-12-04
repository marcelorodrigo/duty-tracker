import { computed } from 'vue'
import type { OnCallPeriodReport } from '../../../contract/report'
import { useWriteClipboard } from '~/queries/clipboard'
import { myhrSheet } from '~/utils/myhr'

/**
 * The report screen's copy (#502): the MyHR sheet of the report on screen, on the clipboard.
 *
 * The sheet's text is built here rather than in the page so the page stays a rendering of the answer.
 * A refusal is swallowed: the mutation already toasted it, and a copy has no form whose rows could be
 * marked — even the one refusal the contract can raise, a `VALIDATION_FAILED` naming `text`, has
 * nothing on screen to point at (the sheet is never empty, so it should not arise at all).
 */
export function useReportCopy() {
  const { mutateAsync: writeClipboard, isLoading } = useWriteClipboard()

  async function copy(report: OnCallPeriodReport): Promise<void> {
    try {
      await writeClipboard(myhrSheet(report))
    } catch {
      // Reported by the mutation; there is no input on this screen to mark.
    }
  }

  return { copy, pending: computed(() => isLoading.value) }
}
