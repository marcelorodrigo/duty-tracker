<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { CalendarFeedEvent } from '../../../contract/calendar-feed'
import { fieldErrors as detailsOf } from '~/api'
import { useCalendarFeed } from '~/composables/useCalendarFeed'
import { useOnCallPeriods } from '~/composables/useOnCallPeriods'
import { useProfile } from '~/composables/useProfile'
import { calendarFeedEventName, calendarFeedFailure } from '~/utils/calendarFeed'
import { formatDateTime, minutePart } from '~/utils/dates'

/**
 * `/settings/feed` (#609, #505): the profile's incident.io feed, previewed before anything is
 * written. It lives inside Settings rather than at a top-level route.
 *
 * The URL and the preview read the same field, so the screen owns the write too: saving the URL is
 * what makes the preview run, and a blank one clears it. The preview operation fetches and parses in
 * the main process, and its two lists are the events the app would propose — the parser drops
 * all-day events and sub-daily recurrences before they get here.
 *
 * An event becomes an incident on the current period, not on a period of its own: one feed event is
 * one disturbance to log, and the period it happened in already exists. The incident operation still
 * decides whether the window fits that period and whether it overlaps, and its refusal is the toast
 * the mutation raises; the screen only stops offering the action when there is no current period.
 */
const { profile, pending: profilePending, error: profileError, save } = useProfile()
const {
  currentPeriod,
  statusOf,
  now,
  pending: periodsPending,
  error: periodsError
} = useOnCallPeriods({ findCurrent: true })

/**
 * The period an event can be logged on: the current one, which only an active period is. A
 * scheduled period is the home screen's "current" one too, but an incident may not sit in the
 * future, so the feed's action waits until that period begins. (The period detail's `canLog` is
 * wider on purpose: a past period can still be corrected there.)
 */
const incidentPeriod = computed(() => {
  const period = currentPeriod.value

  return period !== null && statusOf(period) === 'active' ? period : null
})

const hasFeedUrl = computed(() => (profile.value?.calendarFeedUrl ?? '').trim() !== '')

const {
  preview,
  pending: previewPending,
  error: previewError,
  logging,
  refresh,
  logIncident
} = useCalendarFeed({
  enabled: hasFeedUrl,
  onCallPeriodId: () => incidentPeriod.value?.id ?? null
})

const failure = computed(() =>
  previewError.value === null ? null : calendarFeedFailure(previewError.value)
)

const feedUrl = ref('')
const urlError = ref('')
const savingUrl = ref(false)

watch(
  profile,
  (value) => {
    feedUrl.value = value?.calendarFeedUrl ?? ''
  },
  { immediate: true }
)

async function saveUrl(): Promise<void> {
  if (savingUrl.value) {
    return
  }

  savingUrl.value = true
  urlError.value = ''

  try {
    // Only this field: the operation keeps every value the request omits, and a blank URL is the one
    // value that clears the stored one.
    await save({ calendarFeedUrl: feedUrl.value.trim() })
  } catch (error) {
    // A complaint that names the input belongs under it; everything else was toasted when the
    // mutation settled, and the input keeps what was typed.
    urlError.value = detailsOf(error).calendarFeedUrl ?? ''
  } finally {
    savingUrl.value = false
  }
}

const upcoming = computed(() => preview.value?.upcoming ?? [])
const past = computed(() => preview.value?.past ?? [])
const previewEmpty = computed(
  () => preview.value !== undefined && upcoming.value.length === 0 && past.value.length === 0
)
const noCurrentPeriod = computed(
  () => !periodsPending.value && periodsError.value === null && incidentPeriod.value === null
)

/** The next handover is known but has not begun: a different problem from having no period. */
const nextPeriodIsScheduled = computed(
  () => currentPeriod.value !== null && statusOf(currentPeriod.value) === 'scheduled'
)

/**
 * Whether the event can be logged as an incident now. An incident may not end in the future, so an
 * upcoming event — and a past event that is still running — waits; the operation would refuse it.
 */
function canLog(event: CalendarFeedEvent): boolean {
  const current = now.value

  return current !== null && minutePart(event.endDateTime) <= current
}
</script>

<template>
  <UContainer>
    <div class="py-6">
      <div class="mb-6 flex items-center gap-2">
        <UButton
          to="/"
          icon="i-lucide-arrow-left"
          variant="ghost"
          color="neutral"
          aria-label="Back to the periods"
        />
        <h1 class="flex-1 text-2xl font-semibold text-highlighted">
          Calendar feed
        </h1>
      </div>

      <p class="text-muted mb-6 max-w-2xl text-sm">
        Preview what the incident.io calendar feed would propose before anything is written. Only
        events with a time of day are shown: all-day events and hourly, minutely or secondly
        recurrences are dropped by the parser.
      </p>

      <div
        v-if="profilePending && !profile"
        class="flex justify-center py-12"
      >
        <UIcon
          name="i-lucide-loader-circle"
          class="text-muted animate-spin text-2xl"
        />
      </div>

      <template v-else-if="profile">
        <UAlert
          v-if="profileError !== null"
          class="mb-4"
          color="error"
          icon="i-lucide-alert-circle"
          title="The profile could not be re-read"
          :description="profileError.message"
        />

        <form
          class="mb-8 max-w-2xl space-y-2"
          @submit.prevent="saveUrl"
        >
          <UFormField
            label="Incident.io calendar feed URL"
            :error="urlError"
          >
            <div class="flex items-start gap-2">
              <UInput
                v-model="feedUrl"
                data-test="feed-url"
                type="url"
                placeholder="https://app.incident.io/…"
                :disabled="savingUrl"
                class="flex-1"
              />
              <UButton
                type="submit"
                icon="i-lucide-save"
                :loading="savingUrl"
                data-test="save-feed-url"
              >
                Save and preview
              </UButton>
            </div>
          </UFormField>

          <p class="text-muted text-xs">
            Only HTTPS URLs from app.incident.io are accepted, and an empty field clears the saved
            one. Saving with a URL previews it.
          </p>
        </form>

        <p
          v-if="!hasFeedUrl"
          class="text-muted rounded-lg border border-dashed border-default py-8 text-center text-sm"
          data-test="no-feed-url"
        >
          No calendar feed URL is saved. Paste the incident.io feed URL above and save it to
          preview its events.
        </p>

        <section
          v-else
          class="space-y-6"
        >
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-highlighted text-sm font-semibold">
              Events
            </h2>
            <UButton
              icon="i-lucide-refresh-cw"
              variant="ghost"
              color="neutral"
              size="sm"
              :loading="previewPending"
              data-test="refresh-feed"
              @click="refresh"
            >
              Refresh
            </UButton>
          </div>

          <div
            v-if="previewPending && preview === undefined"
            class="flex justify-center py-12"
            data-test="feed-loading"
          >
            <UIcon
              name="i-lucide-loader-circle"
              class="text-muted animate-spin text-2xl"
            />
          </div>

          <UAlert
            v-else-if="failure !== null"
            color="error"
            icon="i-lucide-alert-circle"
            :title="failure.title"
            :description="failure.description"
            data-test="feed-error"
          >
            <template #actions>
              <UButton
                icon="i-lucide-refresh-cw"
                variant="outline"
                color="neutral"
                data-test="retry-feed"
                @click="refresh"
              >
                Try again
              </UButton>
            </template>
          </UAlert>

          <p
            v-else-if="previewEmpty"
            class="text-muted rounded-lg border border-dashed border-default py-8 text-center text-sm"
            data-test="feed-empty"
          >
            The feed held no events in its window. The preview looks at the year behind and the ten
            years ahead.
          </p>

          <template v-else-if="preview">
            <UAlert
              v-if="noCurrentPeriod"
              color="warning"
              icon="i-lucide-calendar-off"
              :title="nextPeriodIsScheduled
                ? 'The next period has not started'
                : 'There is no current on-call period'"
              :description="nextPeriodIsScheduled
                ? 'An incident cannot start in the future. These events can be logged once that period begins.'
                : 'Create one first, and an event can be logged as an incident on it.'"
              data-test="no-current-period"
            />

            <UAlert
              v-else-if="periodsError !== null"
              color="error"
              icon="i-lucide-alert-circle"
              title="The current period could not be read"
              :description="periodsError.message"
              data-test="period-error"
            />

            <div class="space-y-6">
              <div
                v-for="list in [
                  { title: 'Upcoming', events: upcoming, test: 'upcoming', empty: 'No upcoming events.' },
                  { title: 'Past year', events: past, test: 'past', empty: 'No events in the past year.' }
                ]"
                :key="list.test"
                data-test="event-list"
              >
                <h3 class="text-muted mb-2 text-xs font-medium">
                  {{ list.title }}
                </h3>

                <p
                  v-if="list.events.length === 0"
                  class="text-muted text-xs"
                  :data-test="`no-${list.test}-events`"
                >
                  {{ list.empty }}
                </p>

                <ul
                  v-else
                  class="space-y-2"
                >
                  <li
                    v-for="(event, index) in list.events"
                    :key="`${event.startDateTime}-${event.endDateTime}-${event.summary}-${index}`"
                    class="flex items-center justify-between gap-3 rounded-lg border border-default p-3"
                    :data-test="`${list.test}-event`"
                  >
                    <div class="min-w-0">
                      <p class="text-highlighted truncate text-sm font-medium">
                        {{ calendarFeedEventName(event) }}
                      </p>
                      <p class="text-muted text-xs">
                        {{ formatDateTime(event.startDateTime) }} →
                        {{ formatDateTime(event.endDateTime) }}
                      </p>
                    </div>
                    <span
                      v-if="!canLog(event)"
                      class="text-muted shrink-0 text-xs"
                      data-test="not-loggable"
                    >
                      Not finished yet
                    </span>
                    <UButton
                      v-else
                      icon="i-lucide-plus"
                      variant="outline"
                      color="neutral"
                      size="xs"
                      :loading="logging"
                      :disabled="logging || noCurrentPeriod"
                      data-test="add-event"
                      @click="logIncident(event)"
                    >
                      Add incident
                    </UButton>
                  </li>
                </ul>
              </div>
            </div>
          </template>
        </section>
      </template>

      <p
        v-else
        class="text-muted py-12 text-center text-sm"
        data-test="no-profile"
      >
        No profile found, so the feed has no URL to read.
      </p>
    </div>
  </UContainer>
</template>
