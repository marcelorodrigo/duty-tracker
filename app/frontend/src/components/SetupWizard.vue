<script setup lang="ts">
import Decimal from 'decimal.js'
import { computed, ref, watch } from 'vue'
import type { ThemePreference } from '~/contract/theme'
import { fieldErrors as detailsOf, messageForError } from '~/api'
import AppAlert from '~/components/AppAlert.vue'
import AppBadge from '~/components/AppBadge.vue'
import AppButton from '~/components/AppButton.vue'
import AppField from '~/components/AppField.vue'
import AppLogo from '~/components/AppLogo.vue'
import { useAppearance } from '~/composables/useAppearance'
import { useCalendarFeed } from '~/composables/useCalendarFeed'
import { useProfile } from '~/composables/useProfile'
import { useSetup } from '~/composables/useSetup'
import { calendarFeedEventName, calendarFeedFailure } from '~/utils/calendarFeed'
import { formatDateTime } from '~/utils/dates'
import { exactDecimalText, isDecimalText } from '~/utils/decimal'

/**
 * The first-run onboarding wizard (#504): a four-step guided deck inside the setup gate.
 *
 * Step 1 applies the appearance preference, Step 2 asks for the compensation values and sends only
 * those fields, Step 3 connects and previews the incident.io calendar feed, and Step 4 reviews the
 * settings before recording the setup. Working days and hours stay at the seeded defaults.
 */
type StepKey = 'appearance' | 'compensation' | 'feed' | 'finish'

const STEPS: readonly { key: StepKey, label: string }[] = [
  { key: 'appearance', label: '1. Appearance' },
  { key: 'compensation', label: '2. Compensation' },
  { key: 'feed', label: '3. incident.io' },
  { key: 'finish', label: '4. Finish' }
]

const THEME_OPTIONS: readonly { key: ThemePreference, name: string, description: string }[] = [
  { key: 'system', name: 'System', description: 'Follows macOS' },
  { key: 'light', name: 'Light', description: 'Light appearance' },
  { key: 'dark', name: 'Dark', description: 'Dark appearance' }
]

const HIGH_HOURLY_RATE = new Decimal(200)

const emit = defineEmits<{ finished: [] }>()

const stepIndex = ref(0)
const isLast = computed(() => stepIndex.value === STEPS.length - 1)

const { complete, completing } = useSetup()
const { preference, saving: savingTheme, error: themeError, choose } = useAppearance()
const { profile, pending: profilePending, error: profileError, save } = useProfile()

// Declared before the immediate profile watcher: a cached profile can initialize the wizard
// synchronously during setup.
const feedUrl = ref('')
const confirmedFeedUrl = ref<string | null>(null)

function chooseTheme(key: ThemePreference): void {
  void choose(key)
}

/* ---- Compensation ------------------------------------------------------------------------- */

const hourlyRate = ref('')
const standbyWeekdaySaturdayPercentage = ref('')
const standbyWeekdaySundayHolidayPercentage = ref('')
const compensationErrors = ref<Record<string, string>>({})
const savingCompensation = ref(false)
const compensationSaved = ref(false)

watch(
  [hourlyRate, standbyWeekdaySaturdayPercentage, standbyWeekdaySundayHolidayPercentage],
  () => {
    compensationSaved.value = false
  }
)

const profileInitialized = ref(false)

watch(
  profile,
  (value) => {
    if (value === undefined || profileInitialized.value) {
      return
    }

    profileInitialized.value = true
    standbyWeekdaySaturdayPercentage.value = value.standbyWeekdaySaturdayPercentage
    standbyWeekdaySundayHolidayPercentage.value = value.standbyWeekdaySundayHolidayPercentage
    initializeFeed(value.calendarFeedUrl ?? '')
  },
  { immediate: true }
)

const highHourlyRate = computed(() => {
  const text = hourlyRate.value.trim()

  return isDecimalText(text) && new Decimal(text).greaterThan(HIGH_HOURLY_RATE)
})

function buildCompensation() {
  const errors: Record<string, string> = {}

  if (!isDecimalText(hourlyRate.value.trim())) {
    errors.hourlyRate = 'Enter your hourly rate, such as 42.50.'
  }

  if (!isDecimalText(standbyWeekdaySaturdayPercentage.value.trim())) {
    errors.standbyWeekdaySaturdayPercentage = 'Enter a number, such as 0.067.'
  }

  if (!isDecimalText(standbyWeekdaySundayHolidayPercentage.value.trim())) {
    errors.standbyWeekdaySundayHolidayPercentage = 'Enter a number, such as 0.084.'
  }

  compensationErrors.value = errors

  if (Object.keys(errors).length > 0) {
    return null
  }

  return {
    hourlyRate: exactDecimalText(hourlyRate.value),
    standbyWeekdaySaturdayPercentage: exactDecimalText(standbyWeekdaySaturdayPercentage.value),
    standbyWeekdaySundayHolidayPercentage: exactDecimalText(
      standbyWeekdaySundayHolidayPercentage.value
    )
  }
}

async function saveCompensation(): Promise<boolean> {
  if (savingCompensation.value) {
    return false
  }

  const request = buildCompensation()

  if (request === null) {
    return false
  }

  if (profile.value === undefined) {
    return false
  }

  if (compensationSaved.value) {
    return true
  }

  savingCompensation.value = true
  compensationErrors.value = {}

  try {
    await save(request)
    compensationSaved.value = true

    return true
  } catch (error) {
    compensationErrors.value = { ...detailsOf(error) }

    return false
  } finally {
    savingCompensation.value = false
  }
}

/* ---- incident.io calendar feed ------------------------------------------------------------ */

const feedFieldError = ref('')
const savingFeed = ref(false)
const lastPreviewedUrl = ref<string | null>(null)
let refreshingFeed: Promise<boolean> | null = null
let clearPointerDown = false

const hasConfirmedFeed = computed(
  () => confirmedFeedUrl.value !== null && confirmedFeedUrl.value !== ''
)
const feedMatchesConfirmed = computed(
  () => confirmedFeedUrl.value !== null && feedUrl.value.trim() === confirmedFeedUrl.value
)

const {
  preview,
  pending: previewPending,
  error: previewError,
  reloadPreview
} = useCalendarFeed({
  enabled: computed(() => hasConfirmedFeed.value && !savingFeed.value)
})

const previewFailure = computed(() =>
  previewError.value === null ? null : calendarFeedFailure(previewError.value)
)
const feedVerified = computed(
  () =>
    hasConfirmedFeed.value &&
    feedMatchesConfirmed.value &&
    !savingFeed.value &&
    !previewPending.value &&
    previewError.value === null &&
    preview.value !== undefined
)
const upcomingShifts = computed(() => (preview.value?.upcoming ?? []).slice(0, 3))
const upcomingCount = computed(() => (preview.value?.upcoming ?? []).length)
const upcomingNoun = computed(() => (upcomingCount.value === 1 ? 'shift' : 'shifts'))
const savedFeedVerified = computed(
  () =>
    hasConfirmedFeed.value &&
    !previewPending.value &&
    previewError.value === null &&
    preview.value !== undefined &&
    lastPreviewedUrl.value === confirmedFeedUrl.value
)
const savedFeedSummary = computed(() =>
  savedFeedVerified.value
    ? `Connected (${upcomingCount.value} ${upcomingNoun.value})`
    : 'Connected'
)

watch([preview, previewError, previewPending, confirmedFeedUrl], () => {
  if (
    !previewPending.value &&
    hasConfirmedFeed.value &&
    (preview.value !== undefined || previewError.value !== null)
  ) {
    lastPreviewedUrl.value = confirmedFeedUrl.value
  }
})

function onFeedInput(): void {
  feedFieldError.value = ''
}

function initializeFeed(url: string): void {
  feedUrl.value = url
  confirmedFeedUrl.value = url.trim()
}

function feedFieldMessage(error: unknown): string {
  const details = detailsOf(error)

  return (
    details.calendarFeedUrl ??
    (Object.keys(details).length > 0 ? messageForError(error, '') : '')
  )
}

async function persistFeedUrl(url: string): Promise<boolean> {
  if (confirmedFeedUrl.value === url) {
    return true
  }

  if (savingFeed.value) {
    return false
  }

  savingFeed.value = true
  feedFieldError.value = ''

  try {
    await save({ calendarFeedUrl: url })
    confirmedFeedUrl.value = url

    return true
  } catch (error) {
    feedFieldError.value = feedFieldMessage(error)

    return false
  } finally {
    savingFeed.value = false
  }
}

async function runRefreshFeed(): Promise<boolean> {
  const url = feedUrl.value.trim()

  if (url === '') {
    feedFieldError.value = ''

    return true
  }

  if (confirmedFeedUrl.value !== url) {
    return persistFeedUrl(url)
  }

  if (savingFeed.value || previewPending.value) {
    return true
  }

  await reloadPreview()

  return true
}

async function refreshFeed(): Promise<boolean> {
  if (refreshingFeed !== null) {
    return refreshingFeed
  }

  const task = runRefreshFeed()
  refreshingFeed = task

  try {
    return await task
  } finally {
    if (refreshingFeed === task) {
      refreshingFeed = null
    }
  }
}

function onClearPointerDown(): void {
  clearPointerDown = true
}

function onClearPointerUp(): void {
  clearPointerDown = false
}

function onFeedPaste(): void {
  setTimeout(() => {
    if (feedUrl.value.trim() !== '') {
      void refreshFeed()
    }
  }, 0)
}

function onFeedBlur(event: FocusEvent): void {
  const target = event.relatedTarget

  // Clear is an explicit wipe, not a reason to auto-save the URL the user is leaving.
  if (
    clearPointerDown ||
    (target instanceof Element && target.closest('[data-test="clear-feed"]') !== null)
  ) {
    clearPointerDown = false

    return
  }

  const url = feedUrl.value.trim()

  if (url === '' || lastPreviewedUrl.value === url) {
    return
  }

  void refreshFeed()
}

async function clearFeed(): Promise<void> {
  if (savingFeed.value) {
    return
  }

  feedUrl.value = ''
  feedFieldError.value = ''

  if (confirmedFeedUrl.value === '') {
    return
  }

  savingFeed.value = true

  try {
    await save({ calendarFeedUrl: '' })
    confirmedFeedUrl.value = ''
    lastPreviewedUrl.value = null
  } catch (error) {
    feedFieldError.value = feedFieldMessage(error)
    feedUrl.value = confirmedFeedUrl.value ?? ''
  } finally {
    savingFeed.value = false
  }
}

/* ---- Navigation and completion ------------------------------------------------------------ */

function goToStep(index: number): void {
  stepIndex.value = index
}

async function record(): Promise<boolean> {
  try {
    await complete()

    return true
  } catch {
    return false
  }
}

async function finish(): Promise<void> {
  const saved = await saveCompensation()

  if (!saved) {
    stepIndex.value = 1

    return
  }

  if (await record()) {
    emit('finished')
  }
}

async function next(): Promise<void> {
  if (stepIndex.value === 1) {
    const saved = await saveCompensation()

    if (!saved) {
      return
    }
  }

  if (stepIndex.value === 2) {
    const pending = refreshingFeed

    if (pending !== null) {
      if (!(await pending)) {
        return
      }
    } else if (
      feedUrl.value.trim() !== '' &&
      feedUrl.value.trim() !== confirmedFeedUrl.value
    ) {
      if (!(await refreshFeed())) {
        return
      }
    }
  }

  if (stepIndex.value < STEPS.length - 1) {
    stepIndex.value += 1

    return
  }

  await finish()
}

async function skipAll(): Promise<void> {
  if (await record()) {
    emit('finished')
  }
}

function back(): void {
  if (stepIndex.value > 0) {
    stepIndex.value -= 1
  }
}

function skipFeed(): void {
  stepIndex.value = 3
}

const appearanceLabel = computed(() => {
  const found = THEME_OPTIONS.find((option) => option.key === preference.value)

  return found?.name ?? 'System'
})

const summaryHourlyRate = computed(() => hourlyRate.value.trim())
const summaryStandbyWeekday = computed(
  () => standbyWeekdaySaturdayPercentage.value || profile.value?.standbyWeekdaySaturdayPercentage || ''
)
const summaryStandbySunday = computed(
  () => standbyWeekdaySundayHolidayPercentage.value || profile.value?.standbyWeekdaySundayHolidayPercentage || ''
)
const busy = computed(
  () => completing.value || savingCompensation.value || savingTheme.value || savingFeed.value
)
</script>

<template>
  <div
    class="app-wizard"
    data-test="setup-wizard"
  >
    <section class="app-wizard__deck">
      <div
        class="app-wizard__progress"
        aria-hidden="true"
      >
        <span
          v-for="(step, index) in STEPS"
          :key="step.key"
          class="app-wizard__progress-segment"
          :class="{ 'app-wizard__progress-segment--filled': index <= stepIndex }"
        />
      </div>

      <header class="app-wizard__topbar">
        <AppLogo />
        <nav
          class="app-wizard__tabs"
          aria-label="Onboarding steps"
        >
          <button
            v-for="(step, index) in STEPS"
            :key="step.key"
            type="button"
            class="app-wizard__tab"
            :class="{
              'app-wizard__tab--active': index === stepIndex,
              'app-wizard__tab--done': index < stepIndex
            }"
            :aria-current="index === stepIndex ? 'step' : undefined"
            :data-test="`step-${step.key}`"
            @click="goToStep(index)"
          >
            {{ step.label }}
          </button>
        </nav>
      </header>

      <div class="app-wizard__split">
        <div class="app-wizard__main">
          <!-- Step 1: Appearance -->
          <template v-if="stepIndex === 0">
            <div>
              <h1 class="app-wizard__title">
                Welcome to Duty Tracker
              </h1>
              <p class="app-wizard__subtitle">
                Track on-call shifts, log incidents, and copy a MyHR compensation report.
              </p>
            </div>

            <div class="app-wizard__field">
              <span class="app-wizard__label">Window appearance</span>
              <fieldset
                class="app-theme-grid"
                aria-label="Appearance"
              >
                <button
                  v-for="option in THEME_OPTIONS"
                  :key="option.key"
                  type="button"
                  class="app-theme-card"
                  :aria-pressed="preference === option.key"
                  :data-test="`theme-${option.key}`"
                  :disabled="savingTheme"
                  @click="chooseTheme(option.key)"
                >
                  <span
                    class="app-theme-card__preview"
                    :class="`app-theme-card__preview--${option.key}`"
                    aria-hidden="true"
                  >
                    <span
                      class="app-theme-card__pane"
                      :class="option.key === 'system' ? 'app-theme-card__pane--light' : `app-theme-card__pane--${option.key}`"
                    >
                      <span class="app-theme-card__bar" />
                      <span class="app-theme-card__bar app-theme-card__bar--short" />
                    </span>
                    <span
                      v-if="option.key === 'system'"
                      class="app-theme-card__pane app-theme-card__pane--dark"
                    >
                      <span class="app-theme-card__bar" />
                      <span class="app-theme-card__bar app-theme-card__bar--short" />
                    </span>
                  </span>
                  <span class="app-theme-card__name">{{ option.name }}</span>
                  <span class="app-theme-card__description">{{ option.description }}</span>
                </button>
              </fieldset>
            </div>

            <AppAlert
              v-if="themeError !== null"
              tone="err"
              title="The appearance could not be read"
              :description="themeError.message"
            />
          </template>

          <!-- Step 2: Compensation -->
          <template v-else-if="stepIndex === 1">
            <div>
              <h1 class="app-wizard__title">
                Hourly rate and standby
              </h1>
              <p class="app-wizard__subtitle">
                Enter your hourly rate. Standby percentages default to the WCA values.
              </p>
            </div>

            <p
              v-if="profilePending && profile === undefined"
              class="app-loading"
            >
              Loading…
            </p>

            <AppAlert
              v-else-if="profileError !== null && profile === undefined"
              tone="err"
              title="Your profile could not be read"
              :description="profileError.message"
            />

            <template v-else-if="profile">
              <AppField
                label="Hourly rate"
                name="hourly-rate"
                :invalid="Boolean(compensationErrors.hourlyRate)"
                :disabled="savingCompensation"
              >
                <span class="app-field__prefix-control">
                  <span
                    class="app-field__prefix"
                    aria-hidden="true"
                  >€</span>
                  <input
                    id="hourly-rate"
                    v-model="hourlyRate"
                    aria-label="Hourly rate"
                    inputmode="decimal"
                    placeholder="42.50"
                    data-test="hourly-rate"
                  >
                </span>
                <template
                  v-if="compensationErrors.hourlyRate"
                  #error
                >
                  {{ compensationErrors.hourlyRate }}
                </template>
              </AppField>

              <AppAlert
                v-if="highHourlyRate"
                tone="attention"
                title="High hourly rate"
                :description="`Confirm €${hourlyRate.trim()}/h. Duty Tracker uses this rate to price every standby day and overtime hour.`"
                data-test="high-rate"
              />

              <div class="app-wizard__grid-2">
                <AppField
                  label="Weekday / Saturday standby"
                  name="standby-weekday"
                  :invalid="Boolean(compensationErrors.standbyWeekdaySaturdayPercentage)"
                  :disabled="savingCompensation"
                >
                  <input
                    id="standby-weekday"
                    v-model="standbyWeekdaySaturdayPercentage"
                    aria-label="Weekday / Saturday standby"
                    inputmode="decimal"
                    placeholder="0.067"
                    data-test="standby-weekday"
                  >
                  <template
                    v-if="compensationErrors.standbyWeekdaySaturdayPercentage"
                    #error
                  >
                    {{ compensationErrors.standbyWeekdaySaturdayPercentage }}
                  </template>
                </AppField>

                <AppField
                  label="Sunday / Holiday standby"
                  name="standby-sunday"
                  :invalid="Boolean(compensationErrors.standbyWeekdaySundayHolidayPercentage)"
                  :disabled="savingCompensation"
                >
                  <input
                    id="standby-sunday"
                    v-model="standbyWeekdaySundayHolidayPercentage"
                    aria-label="Sunday / Holiday standby"
                    inputmode="decimal"
                    placeholder="0.084"
                    data-test="standby-sunday"
                  >
                  <template
                    v-if="compensationErrors.standbyWeekdaySundayHolidayPercentage"
                    #error
                  >
                    {{ compensationErrors.standbyWeekdaySundayHolidayPercentage }}
                  </template>
                </AppField>
              </div>
            </template>
          </template>

          <!-- Step 3: incident.io calendar -->
          <template v-else-if="stepIndex === 2">
            <div>
              <h1 class="app-wizard__title">
                incident.io calendar
              </h1>
              <p class="app-wizard__subtitle">
                Connect your personal incident.io schedule feed to import on-call periods
                automatically.
              </p>
            </div>

            <p
              v-if="profilePending && profile === undefined"
              class="app-loading"
            >
              Loading…
            </p>

            <AppAlert
              v-else-if="profileError !== null && profile === undefined"
              tone="err"
              title="Your profile could not be read"
              :description="profileError.message"
            />

            <template v-else-if="profile">
              <AppField
                label="Calendar feed URL"
                name="feed-url"
                :invalid="Boolean(feedFieldError)"
                :disabled="savingFeed"
              >
                <input
                  id="feed-url"
                  v-model="feedUrl"
                  aria-label="Calendar feed URL"
                  type="url"
                  placeholder="https://app.incident.io/..."
                  data-test="feed-url"
                  @input="onFeedInput"
                  @paste="onFeedPaste"
                  @focusout="onFeedBlur"
                  @keydown.enter.prevent="refreshFeed"
                >
                <template
                  v-if="feedFieldError"
                  #error
                >
                  {{ feedFieldError }}
                </template>
              </AppField>

              <div class="app-wizard__feed-actions">
                <AppButton
                  variant="primary"
                  :loading="savingFeed || previewPending"
                  data-test="preview-feed"
                  @click="refreshFeed"
                >
                  Preview
                </AppButton>
                <AppButton
                  v-if="feedUrl.trim() !== ''"
                  variant="ghost"
                  :disabled="savingFeed"
                  data-test="clear-feed"
                  @pointerdown="onClearPointerDown"
                  @pointerup="onClearPointerUp"
                  @pointercancel="onClearPointerUp"
                  @click="clearFeed"
                >
                  Clear
                </AppButton>
              </div>

              <p
                v-if="previewPending"
                class="app-wizard__hint"
                data-test="feed-loading"
              >
                Fetching the feed…
              </p>

              <AppAlert
                v-if="previewFailure !== null && hasConfirmedFeed && feedMatchesConfirmed"
                tone="err"
                :title="previewFailure.title"
                :description="previewFailure.description"
                data-test="feed-error"
              />

              <AppAlert
                v-if="feedVerified"
                tone="ok"
                title="Feed verified"
                :description="`Found ${upcomingCount} upcoming ${upcomingNoun} ready to sync.`"
                data-test="feed-verified"
              />

              <p
                v-if="!feedVerified && (previewFailure === null || !feedMatchesConfirmed)"
                class="app-wizard__hint"
              >
                Optional. Leave this blank to add periods manually or configure the feed later in
                Settings &gt; Feed.
              </p>
            </template>
          </template>

          <!-- Step 4: Finish -->
          <template v-else>
            <div>
              <h1 class="app-wizard__title">
                Review and finish
              </h1>
              <p class="app-wizard__subtitle">
                Check your settings before opening Duty Tracker.
              </p>
            </div>

            <div class="app-wizard__summary-list">
              <div class="app-wizard__summary-row">
                <span class="app-wizard__summary-key">Appearance</span>
                <span class="app-wizard__summary-value">{{ appearanceLabel }}</span>
              </div>
              <div class="app-wizard__summary-row">
                <span class="app-wizard__summary-key">Hourly rate</span>
                <span class="app-wizard__summary-value app-wizard__mono">{{ summaryHourlyRate === '' ? 'Not set' : `€${summaryHourlyRate} / h` }}</span>
              </div>
              <div class="app-wizard__summary-row">
                <span class="app-wizard__summary-key">Standby percentages</span>
                <span class="app-wizard__summary-value app-wizard__mono">{{ summaryStandbyWeekday }} · {{ summaryStandbySunday }}</span>
              </div>
              <div class="app-wizard__summary-row">
                <span class="app-wizard__summary-key">incident.io calendar</span>
                <span class="app-wizard__summary-value">
                  <AppBadge
                    v-if="hasConfirmedFeed"
                    tone="ok"
                    data-test="summary-feed-saved"
                  >
                    {{ savedFeedSummary }}
                  </AppBadge>
                  <AppBadge
                    v-else
                    tone="neutral"
                    data-test="summary-feed-none"
                  >
                    Not connected
                  </AppBadge>
                  <span
                    v-if="feedUrl.trim() !== '' && !feedMatchesConfirmed"
                    class="app-wizard__hint"
                    data-test="summary-feed-draft"
                  >
                    Draft feed URL not saved.
                  </span>
                  <span
                    v-if="hasConfirmedFeed && feedMatchesConfirmed && previewFailure !== null"
                    class="app-wizard__hint"
                    data-test="summary-feed-error"
                  >
                    Preview failed: {{ previewFailure.description }}
                  </span>
                </span>
              </div>
              <div class="app-wizard__summary-row">
                <span class="app-wizard__summary-key">Default schedule and rates</span>
                <span class="app-wizard__summary-value">Mon–Fri 09:00–17:00, WCA rates (72 slots)</span>
              </div>
            </div>
          </template>
        </div>

        <aside class="app-wizard__help">
          <!-- Step 1 help -->
          <template v-if="stepIndex === 0">
            <p class="app-wizard__help-eyebrow">
              Included defaults
            </p>
            <ul class="app-wizard__help-list">
              <li>
                <strong>Default schedule:</strong> Duty Tracker assumes Monday to Friday, 09:00 to
                17:00 (Amsterdam time).
              </li>
              <li>
                <strong>Overtime allowance table:</strong> All 72 slots from the Jumbo Logistics
                Works Council Agreement (WCA) ship preloaded.
              </li>
              <li>
                <strong>Local storage:</strong> Duty Tracker stores all data in a local database on
                this Mac with no server or account.
              </li>
            </ul>
            <p class="app-wizard__help-footer">
              You can change any default later in <strong>Settings</strong>.
            </p>
          </template>

          <!-- Step 2 help -->
          <template v-else-if="stepIndex === 1">
            <p class="app-wizard__help-eyebrow">
              How Duty Tracker uses these rates
            </p>
            <ul class="app-wizard__help-list">
              <li>
                <strong>Hourly rate:</strong> Prices every standby day and overtime hour in your
                MyHR report.
              </li>
              <li>
                <strong>Standby percentages:</strong> Share of a monthly salary (<span class="app-wizard__mono">hourly rate × 160 h</span>) paid for each standby day.
              </li>
              <li>
                <strong>Overtime allowance table:</strong> Uses the 72 preloaded WCA slots.
              </li>
            </ul>
            <p class="app-wizard__help-footer">
              Edit any overtime slot later in <strong>Settings &gt; Allowance</strong>.
            </p>
          </template>

          <!-- Step 3 help -->
          <template v-else-if="stepIndex === 2">
            <template v-if="feedVerified">
              <p class="app-wizard__help-eyebrow">
                Next 3 upcoming shifts (Europe/Amsterdam)
              </p>
              <ul class="app-wizard__events">
                <li
                  v-for="(event, index) in upcomingShifts"
                  :key="`${event.startDateTime}-${event.endDateTime}-${event.summary}-${index}`"
                  class="app-wizard__event"
                  data-test="upcoming-shift"
                >
                  <div class="app-wizard__event-body">
                    <p class="app-wizard__event-name">
                      {{ calendarFeedEventName(event) }}
                    </p>
                    <p class="app-wizard__event-time">
                      {{ formatDateTime(event.startDateTime) }} →
                      {{ formatDateTime(event.endDateTime) }}
                    </p>
                  </div>
                  <AppBadge tone="ok">
                    Upcoming
                  </AppBadge>
                </li>
              </ul>
              <p
                v-if="upcomingShifts.length === 0"
                class="app-wizard__hint"
              >
                No upcoming shifts.
              </p>
              <p class="app-wizard__help-footer">
                Duty Tracker converts feed times to Europe/Amsterdam and ignores all-day events and
                sub-daily recurrences.
              </p>
            </template>

            <template v-else>
              <p class="app-wizard__help-eyebrow">
                Where to find your feed URL
              </p>
              <ol class="app-wizard__help-list">
                <li>
                  Open <strong>app.incident.io</strong> and go to <strong>On-call &gt; Schedules</strong>.
                </li>
                <li>
                  Select <strong>Subscribe</strong> (or <strong>My shifts &gt; Calendar feed</strong>).
                </li>
                <li>
                  Copy the private <strong>HTTPS</strong> feed URL and paste it on the left.
                </li>
              </ol>
              <p class="app-wizard__help-footer">
                Duty Tracker accepts only HTTPS URLs from <span class="app-wizard__mono">app.incident.io</span>
                and stores no credentials.
              </p>
            </template>
          </template>

          <!-- Step 4 help -->
          <template v-else>
            <p class="app-wizard__help-eyebrow">
              Local storage and changes
            </p>
            <ul class="app-wizard__help-list">
              <li>
                <strong>Local storage:</strong> Duty Tracker keeps all data in a local database on
                this Mac. It sends no telemetry and requires no account.
              </li>
              <li>
                <strong>Editable anytime:</strong> Change your schedule, rates, overtime slots, or
                incident.io URL later in <strong>Settings</strong>.
              </li>
            </ul>
          </template>
        </aside>
      </div>

      <footer class="app-wizard__footer">
        <AppButton
          variant="ghost"
          :loading="completing"
          data-test="skip"
          @click="skipAll"
        >
          Skip for now
        </AppButton>
        <div class="app-wizard__footer-actions">
          <AppButton
            v-if="stepIndex > 0"
            :disabled="busy"
            data-test="back"
            @click="back"
          >
            ← Back
          </AppButton>
          <AppButton
            v-if="stepIndex === 2 && !feedVerified"
            variant="ghost"
            :disabled="busy"
            data-test="skip-feed"
            @click="skipFeed"
          >
            Skip feed
          </AppButton>
          <AppButton
            variant="primary"
            :loading="completing || savingCompensation"
            :disabled="stepIndex === 1 && profile === undefined"
            :data-test="isLast ? 'finish' : 'next'"
            @click="next"
          >
            {{ isLast ? 'Finish and open Duty Tracker' : 'Next →' }}
          </AppButton>
        </div>
      </footer>
    </section>
  </div>
</template>
