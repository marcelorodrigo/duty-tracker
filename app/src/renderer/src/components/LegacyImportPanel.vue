<script setup lang="ts">
import { ref } from 'vue'
import type { LegacyImportResult } from '../../../contract/legacy-export'
import { useLegacyImport } from '~/composables/useLegacyImport'
import { REVIEW_REASON_LABELS } from '~/utils/legacy'

/**
 * The legacy import as both screens offer it: the first-run wizard's second path (#504) and the data
 * screen it stays reachable from.
 *
 * The person picks a file with the OS chooser the hidden input opens; the renderer never sees a path,
 * only the text. The operation validates the whole document before it writes anything, so the two
 * outcomes are the only ones there are — every count that arrived, or one message saying why nothing
 * did — and both are printed here rather than toasted, because the file is the subject.
 */
const emit = defineEmits<{ imported: [result: LegacyImportResult] }>()

const { fileName, busy, imported, failure, chooseFile, submit } = useLegacyImport()

const picker = ref<HTMLInputElement | null>(null)

function openPicker(): void {
  if (!busy.value) {
    picker.value?.click()
  }
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement

  await chooseFile(input.files?.[0])

  // Choosing the same file twice must fire `change` again, which a kept value would swallow.
  input.value = ''
}

async function importDocument(): Promise<void> {
  const result = await submit()

  if (result !== null) {
    emit('imported', result)
  }
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center gap-3 text-sm">
      <UButton
        data-test="choose-file"
        icon="i-lucide-folder-open"
        variant="outline"
        color="neutral"
        :disabled="busy"
        @click="openPicker"
      >
        Choose file
      </UButton>
      <!-- The picker the button opens: the OS chooser, kept in the tab order for a keyboard, and
           labelled for a reader that announces it. -->
      <label
        class="sr-only"
        for="legacy-import-file"
      >The export file to import</label>
      <input
        id="legacy-import-file"
        ref="picker"
        data-test="file"
        class="sr-only"
        type="file"
        accept="application/json,.json"
        :disabled="busy"
        @change="onFile"
      >
      <UButton
        data-test="import"
        label="Import"
        :disabled="busy || fileName === ''"
        :loading="busy"
        @click="importDocument"
      />
      <span
        data-test="file-name"
        class="text-muted"
      >{{ fileName === '' ? 'No file chosen' : fileName }}</span>
    </div>

    <UAlert
      v-if="failure !== null"
      data-test="refusal"
      color="error"
      icon="i-lucide-alert-circle"
      title="The import was refused"
      :description="failure"
    />

    <template v-if="imported !== null">
      <div>
        <h3 class="text-highlighted text-sm font-semibold">
          What arrived
        </h3>
        <dl
          data-test="counts"
          class="mt-2 grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm"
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
      </div>

      <div>
        <h3 class="text-highlighted text-sm font-semibold">
          Holidays to review ({{ imported.holidaysForReview.length }})
        </h3>
        <p
          v-if="imported.holidaysForReview.length === 0"
          data-test="no-review"
          class="text-muted mt-1 text-xs"
        >
          Every stored holiday is one the CAO has.
        </p>
        <template v-else>
          <p class="text-muted mt-1 text-xs">
            The Docker version suggested these dates from a holiday calendar. The app does not propose
            holidays, but a stored holiday still uses the Sunday/Holiday rate and lifts the 15-hour
            standby cap. They arrived as they were; remove the ones you do not want on their period.
          </p>
          <table
            data-test="review"
            class="mt-2 w-full text-left text-sm"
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
                <td>{{ REVIEW_REASON_LABELS[holiday.reason] }}</td>
              </tr>
            </tbody>
          </table>
        </template>
      </div>
    </template>
  </div>
</template>
