import { useToast } from '@nuxt/ui/composables'
import { defineMutation, useMutation } from '@pinia/colada'
import { api, call, reportFailure, reportSuccess } from '~/api'

/**
 * The window's one clipboard write (#502), as a mutation so the copy reports itself the way every
 * other write does: a landed copy confirms, a refused one toasts.
 *
 * The text is the payload. The main process puts it on the OS clipboard unchanged; the sheet it came
 * from is `utils/myhr.ts`, which is a rendering of the report and belongs with the screen that
 * renders it.
 */
export const useWriteClipboard = defineMutation(() => {
  const toast = useToast()

  return useMutation({
    mutation: (text: string) => call(() => api().clipboard.write({ text })),
    onError: (error: unknown) => reportFailure(toast, error, 'Could not copy to the clipboard'),
    onSuccess: () => reportSuccess(toast, 'Copied to the clipboard')
  })
})
