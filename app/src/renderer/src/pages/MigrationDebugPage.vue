<script setup lang="ts">
import { ref } from 'vue'
import type { LegacyImportResult } from '../../../contract/legacy-export'
import type { Result } from '../../../contract/result'
import { api } from '../api'

/**
 * The temporary debug route #498 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). The document is read with a file input — the renderer has no filesystem,
 * and the file's *text* is exactly what `migration:import` takes — and the export is shown in a
 * textarea, so the byte-for-byte round trip can be compared with `diff` against the file.
 *
 * #504 replaces this with the first-run wizard and the Settings screen.
 */

const document = ref('')
const fileName = ref('')
const answer = ref<Result<unknown>>()
const imported = ref<LegacyImportResult>()
const exported = ref('')
const busy = ref(false)

async function chooseFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]

  if (file === undefined) {
    return
  }

  fileName.value = file.name
  document.value = await file.text()

  // Selecting the same file twice must fire `change` again, which a kept value would swallow.
  input.value = ''
}

async function importDocument(): Promise<void> {
  if (busy.value) {
    return
  }

  busy.value = true

  try {
    const result = await api().migration.import({ document: document.value })

    answer.value = result
    imported.value = result.ok ? result.data : undefined
  } finally {
    busy.value = false
  }
}

async function exportDocument(): Promise<void> {
  if (busy.value) {
    return
  }

  busy.value = true

  try {
    const result = await api().migration.export()

    answer.value = result
    exported.value = result.ok ? result.data.document : ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="mx-auto flex max-w-4xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Legacy export debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the import and export of the document the Docker version writes. The import
      only writes into a store that holds nothing but the migrations' seed; it validates the whole
      file first, then writes the five tables in one transaction. The export is byte-identical to the
      file when the clock is in the same minute as its <code>exportedAt</code>.
    </p>

    <div class="flex flex-wrap items-center gap-3 text-sm">
      <input
        data-test="file"
        type="file"
        accept="application/json,.json"
        class="text-muted"
        @change="chooseFile"
      >
      <UButton
        data-test="import"
        label="Import"
        :disabled="busy || document === ''"
        :loading="busy"
        @click="importDocument()"
      />
      <UButton
        color="neutral"
        data-test="export"
        label="Export"
        :disabled="busy"
        :loading="busy"
        @click="exportDocument()"
      />
      <span
        class="text-muted"
        data-test="file-name"
      >{{ fileName === '' ? 'No file chosen' : fileName }}</span>
    </div>

    <template v-if="imported !== undefined">
      <h2 class="text-highlighted text-lg font-semibold">
        Imported
      </h2>
      <dl
        data-test="counts"
        class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm"
      >
        <dt class="text-muted">
          Export written
        </dt>
        <dd class="text-highlighted">
          {{ imported.exportedAt }}
        </dd>
        <dt class="text-muted">
          Profile
        </dt>
        <dd class="text-highlighted">
          {{ imported.counts.profile }}
        </dd>
        <dt class="text-muted">
          Compensation rates
        </dt>
        <dd class="text-highlighted">
          {{ imported.counts.compensationRates }}
        </dd>
        <dt class="text-muted">
          On-call periods
        </dt>
        <dd class="text-highlighted">
          {{ imported.counts.onCallPeriods }}
        </dd>
        <dt class="text-muted">
          Holidays
        </dt>
        <dd class="text-highlighted">
          {{ imported.counts.holidays }}
        </dd>
        <dt class="text-muted">
          Incidents
        </dt>
        <dd class="text-highlighted">
          {{ imported.counts.incidents }}
        </dd>
      </dl>

      <h2 class="text-highlighted text-lg font-semibold">
        Holidays for review ({{ imported.holidaysForReview.length }})
      </h2>
      <p
        v-if="imported.holidaysForReview.length === 0"
        data-test="no-review"
        class="text-muted text-sm"
      >
        Every stored holiday is one the CAO has.
      </p>
      <table
        v-else
        data-test="review"
        class="w-full text-left text-sm"
      >
        <thead class="text-muted">
          <tr>
            <th>Period</th>
            <th>Date</th>
            <th>Name</th>
            <th>Why</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="holiday in imported.holidaysForReview"
            :key="`${holiday.onCallPeriodId}-${holiday.date}`"
          >
            <td>{{ holiday.onCallPeriodId }}</td>
            <td>{{ holiday.date }}</td>
            <td>{{ holiday.name }}</td>
            <td>{{ holiday.reason }}</td>
          </tr>
        </tbody>
      </table>
    </template>

    <pre
      v-if="answer !== undefined"
      data-test="answer"
      class="bg-elevated/50 max-h-96 overflow-auto rounded-md p-4 text-xs"
    >{{ JSON.stringify(answer, null, 2) }}</pre>

    <textarea
      v-if="exported !== ''"
      data-test="document"
      readonly
      rows="12"
      class="bg-elevated/50 rounded-md p-4 font-mono text-xs"
      :value="exported"
    />
  </div>
</template>
