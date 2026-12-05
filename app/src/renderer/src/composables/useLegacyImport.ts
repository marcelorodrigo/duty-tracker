import { computed, ref, shallowRef, type ComputedRef, type Ref } from 'vue'
import type { LegacyImportResult } from '../../../contract/legacy-export'
import { messageForError } from '~/api'
import { useImportLegacyExport } from '~/queries/legacy-export'

/**
 * The import as a screen drives it (#504): a file the person chose, the operation, and the two possible
 * outcomes — what arrived, or the one message saying why nothing did.
 *
 * The panel holds the chosen `File` and reads its text when the import runs, not when the file is
 * picked. A `File` is the renderer's only access to the disk: the person picks it and the browser hands
 * over its text, which is exactly what `migration:import` takes — there is no path and no filesystem
 * call here for the same reason there is no `node:fs`. Reading at submit time is what keeps the name
 * and the text describing the same file when two picks arrive out of order, and it puts a file that
 * cannot be read in the same place as any refusal.
 *
 * Nothing is reported as a toast: the panel prints the outcome where the file was chosen, and a refusal
 * that arrived and vanished would leave the person with a file they cannot explain.
 */
export interface UseLegacyImportResult {
  fileName: ComputedRef<string>
  /** Whether there is a file to send and nothing else in flight; the Import button's disabled state. */
  ready: ComputedRef<boolean>
  busy: Ref<boolean>
  imported: Ref<LegacyImportResult | null>
  /** The refusal's message, as the operation or the read worded it — cleared by the next pick. */
  failure: Ref<string | null>
  chooseFile: (file: File | undefined) => void
  submit: () => Promise<LegacyImportResult | null>
}

export function useLegacyImport(): UseLegacyImportResult {
  const file = shallowRef<File | null>(null)
  const imported = ref<LegacyImportResult | null>(null)
  const failure = ref<string | null>(null)
  const busy = ref(false)

  const { mutateAsync } = useImportLegacyExport()

  function chooseFile(chosen: File | undefined): void {
    file.value = chosen ?? null
    imported.value = null
    failure.value = null
  }

  async function submit(): Promise<LegacyImportResult | null> {
    const chosen = file.value

    if (chosen === null || busy.value) {
      return null
    }

    busy.value = true
    failure.value = null

    try {
      const result = await mutateAsync({ document: await chosen.text() })

      imported.value = result

      return result
    } catch (error) {
      failure.value = messageForError(error, 'That file could not be read.')

      return null
    } finally {
      busy.value = false
    }
  }

  return {
    fileName: computed(() => file.value?.name ?? ''),
    ready: computed(() => file.value !== null && !busy.value),
    busy,
    imported,
    failure,
    chooseFile,
    submit
  }
}
