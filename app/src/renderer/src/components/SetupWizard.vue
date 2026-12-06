<script setup lang="ts">
import { ref } from 'vue'
import type { LegacyImportResult } from '../../../contract/legacy-export'
import { MIGRATION_GUIDE_URL } from '../../../contract/links'
import AppLogo from '~/components/AppLogo.vue'
import FreshSetupStep from '~/components/FreshSetupStep.vue'
import LegacyImportPanel from '~/components/LegacyImportPanel.vue'
import { useSetup } from '~/composables/useSetup'

/**
 * The first thing a new user sees (#504): set up from scratch, or bring the Docker version's history
 * over. It is not a route — the shell decides between this and the app (`SetupGate`), so the wizard
 * cannot be reached from a link and a completed app never shows it.
 *
 * The three ways out all end with `setup:complete`, which records the minute so the wizard does not
 * come back:
 *
 * - **fresh setup** writes the profile and then records the setup. Skipping is the same record without
 *   the write, because the migrations' seed is already a working default — the default profile, the three
 *   base rates and the 72 allowance rows.
 * - **import** writes the five tables in one transaction and *then* records the setup. The store counts
 *   as set up from that moment, so `SetupGate` keeps the wizard up until `finished` is emitted: the
 *   summary of what arrived is only read after the write it describes.
 */
const emit = defineEmits<{ finished: [] }>()

type Step = 'choose' | 'fresh' | 'import'

const step = ref<Step>('choose')
const imported = ref<LegacyImportResult | null>(null)
const { complete, completing } = useSetup()

/** The write that says the wizard ran. False when it could not be written, which the toast explained. */
async function record(): Promise<boolean> {
  try {
    await complete()

    return true
  } catch {
    return false
  }
}

/**
 * Skipping and finishing the fresh setup: the app appears once the record has landed. A record that did
 * not land leaves the wizard up, because closing it would show a home screen to a store that still says
 * the first run is due.
 */
async function finish(): Promise<void> {
  if (await record()) {
    emit('finished')
  }
}

/**
 * The import landed, so the summary is kept for reading. The setup is recorded by the Continue button
 * below, which is the same write the fresh setup and the skip make: closing the wizard waits for it, and
 * a record that did not land leaves the summary up so Continue can be pressed again.
 */
function recordImport(result: LegacyImportResult): void {
  imported.value = result
}
</script>

<template>
  <div class="flex min-h-screen justify-center px-6 py-16">
    <div class="w-full max-w-2xl">
      <AppLogo class="mb-6" />

      <template v-if="step === 'choose'">
        <h1 class="text-highlighted text-2xl font-semibold">
          Welcome to Duty Tracker
        </h1>
        <p class="text-muted mt-2 text-sm">
          Your history lives in one file on this computer. Choose how to start.
        </p>

        <div class="mt-6 grid gap-4 sm:grid-cols-2">
          <UCard data-test="path-fresh">
            <h2 class="text-highlighted font-medium">
              Start from scratch
            </h2>
            <p class="text-muted mt-1 text-sm">
              Set your hourly rate and working days. The allowance table the app ships with stays as it
              is.
            </p>
            <UButton
              class="mt-4"
              data-test="choose-fresh"
              @click="step = 'fresh'"
            >
              Set up my profile
            </UButton>
          </UCard>

          <UCard data-test="path-import">
            <h2 class="text-highlighted font-medium">
              Import from the Docker version
            </h2>
            <p class="text-muted mt-1 text-sm">
              Read the export file the Docker version writes: your profile, rate table, on-call
              periods, holidays and incidents. Everything arrives, or nothing does.
            </p>
            <UButton
              class="mt-4"
              variant="outline"
              color="neutral"
              data-test="choose-import"
              @click="step = 'import'"
            >
              Import a file
            </UButton>
          </UCard>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4">
          <UButton
            variant="ghost"
            color="neutral"
            data-test="skip"
            :loading="completing"
            @click="finish"
          >
            Skip for now
          </UButton>
          <p class="text-muted text-xs">
            Skipping keeps the default profile and the shipped rate table; both screens in Settings can
            change them later.
          </p>
        </div>
      </template>

      <template v-else-if="step === 'fresh'">
        <FreshSetupStep
          @saved="finish"
          @back="step = 'choose'"
        />
      </template>

      <template v-else>
        <h1 class="text-highlighted text-2xl font-semibold">
          Import from the Docker version
        </h1>
        <!-- The file comes from a version of the app this one replaces, so the step that asks for it
             is the one that has to say how to get it (#511). -->
        <p class="text-muted mt-2 text-sm">
          Export your data from the Docker app first — the
          <a
            data-test="migration-guide"
            class="text-primary underline"
            :href="MIGRATION_GUIDE_URL"
            target="_blank"
            rel="noreferrer"
          >migration guide</a>
          walks through it, from starting the final Docker version to comparing the numbers afterwards.
        </p>
        <p class="text-muted mt-1 mb-4 text-xs">
          The file is validated whole: a truncated or edited document is refused and nothing is written.
          A refused file leaves the app as it was. Go back to set it up from scratch instead.
        </p>

        <LegacyImportPanel @imported="recordImport" />

        <div class="mt-6 flex items-center gap-2 border-t border-default pt-4">
          <UButton
            v-if="imported !== null"
            data-test="finish-import"
            :loading="completing"
            @click="finish"
          >
            Continue
          </UButton>
          <UButton
            variant="ghost"
            color="neutral"
            data-test="back"
            :disabled="completing"
            @click="step = 'choose'"
          >
            Back
          </UButton>
        </div>
      </template>
    </div>
  </div>
</template>
