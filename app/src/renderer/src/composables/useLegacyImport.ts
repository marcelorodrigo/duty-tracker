import { ref, type Ref } from 'vue'
import type { LegacyImportResult } from '../../../contract/legacy-export'
import { messageForError } from '~/api'
import { useImportLegacyExport } from '~/queries/legacy-export'

/**
 * The import as a screen drives it (#504): a file the person chose, its text, the operation, and the
 * two possible outcomes — what arrived, or the one message saying why nothing did.
 *
 * A `File` is the renderer's only access to the disk: the person picks it, the browser hands over its
 * text, and the text is exactly what `migration:import` takes. There is no path and no filesystem call
 * here for the same reason there is no `node:fs` — the document travels as text, and the operation
 * validates all of it before it writes anything.
 *
 * Nothing is reported as a toast: the panel prints the outcome where the file was chosen, and a refusal
 * that arrived and vanished would leave the person with a file they cannot explain.
 */
export interface UseLegacyImportResult {
  fileName: Ref<string>
  busy: Ref<boolean>
  imported: Ref<LegacyImportResult | null>
  /** The refusal's message, as the operation worded it — cleared by the next attempt. */
  failure: Ref<string | null>
  chooseFile: (file: File | undefined) => Promise<void>
  submit: () => Promise<LegacyImportResult | null>
  reset: () => void
}

export function useLegacyImport(): UseLegacyImportResult {
  const document = ref('')
  const fileName = ref('')
  const imported = ref<LegacyImportResult | null>(null)
  const failure = ref<string | null>(null)
  const busy = ref(false)

  const { mutateAsync } = useImportLegacyExport()

  async function chooseFile(file: File | undefined): Promise<void> {
    if (file === undefined) {
      return
    }

    fileName.value = file.name
    document.value = await file.text()
    imported.value = null
    failure.value = null
  }

  async function submit(): Promise<LegacyImportResult | null> {
    if (busy.value || document.value === '') {
      return null
    }

    busy.value = true
    failure.value = null

    try {
      const result = await mutateAsync({ document: document.value })

      imported.value = result

      return result
    } catch (error) {
      failure.value = messageForError(error)

      return null
    } finally {
      busy.value = false
    }
  }

  function reset(): void {
    document.value = ''
    fileName.value = ''
    imported.value = null
    failure.value = null
  }

  return { fileName, busy, imported, failure, chooseFile, submit, reset }
}
