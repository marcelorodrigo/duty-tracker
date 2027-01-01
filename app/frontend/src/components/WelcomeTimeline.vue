<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import type { Holiday, OnCallPeriod } from '~/contract/on-call-period'
import AppBadge from '~/components/AppBadge.vue'
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'
import OnCallPeriodStatusBadge from '~/components/OnCallPeriodStatusBadge.vue'
import { usePeriodSheet } from '~/composables/usePeriodSheet'
import {
  daysBetween,
  formatDate,
  formatDateBlock,
  formatDateTime,
  formatMonthYear,
  minutesBetween,
  type DateBlock
} from '~/utils/dates'

/**
 * `Current` when no period is in progress: the off-call welcome screen. It answers "when is the
 * next handover?" and "what did I just finish?" while the ledger keeps the complete history.
 *
 * It is presentational: `CurrentPage` owns the period walk and the clock, and mounts this only
 * once the walk is complete. `upcoming` arrives nearest handover first and `past` newest first;
 * the timeline caps the earlier rows at three so the page stays a welcome screen, and links to the
 * ledger for the rest.
 */
const props = defineProps<{
  /** The business wall clock, already answered; the Today marker and labels are never guessed. */
  now: string
  /** Scheduled periods, nearest handover first. */
  upcoming: readonly OnCallPeriod[]
  /** Ended periods, newest first. */
  past: readonly OnCallPeriod[]
}>()

const { openCreate } = usePeriodSheet()

interface HolidayChip {
  key: string
  label: string
}

interface TimelineRow {
  period: OnCallPeriod
  date: DateBlock
  range: string
  duration: string
  holidays: HolidayChip[]
  past: boolean
  isNext: boolean
  status: 'scheduled' | 'past'
  detail: string
}

interface TimelineSection {
  key: string
  label: string
  rows: TimelineRow[]
  showAllPeriods: boolean
}

const nextPeriod = computed<OnCallPeriod | null>(() => props.upcoming[0] ?? null)

const todayBlock = computed(() => formatDateBlock(props.now))

const daysToNext = computed<number | null>(() => {
  const next = nextPeriod.value

  return next === null ? null : daysBetween(props.now, next.startDateTime)
})

const hasUpcoming = computed(() => props.upcoming.length > 0)

const headerSubtitle = computed(() => {
  const next = nextPeriod.value
  const days = daysToNext.value

  if (next === null || days === null) {
    return 'No on-call period is in progress. Nothing is scheduled yet.'
  }

  return `No on-call period is in progress. Next handover ${formatDateTime(next.startDateTime)} — ${relativePhrase(days, 'upcoming')}.`
})

const todayNote = computed(() => {
  const days = daysToNext.value

  if (days === null) {
    return 'No upcoming handover'
  }

  return days <= 0 ? 'Next handover today' : `${pluralDays(days)} off call before the next handover`
})

const sections = computed<TimelineSection[]>(() => {
  const byMonth = new Map<string, TimelineSection>()
  let isNextHandover = true

  for (const period of props.upcoming) {
    const key = period.startDateTime.slice(0, 7)
    let section = byMonth.get(key)

    if (section === undefined) {
      section = {
        key,
        label: formatMonthYear(period.startDateTime),
        rows: [],
        showAllPeriods: false
      }
      byMonth.set(key, section)
    }

    section.rows.push(upcomingRow(period, isNextHandover))
    isNextHandover = false
  }

  const recentPast = props.past.slice(0, 3)

  if (recentPast.length === 0) {
    return [...byMonth.values()]
  }

  return [
    ...byMonth.values(),
    {
      key: 'earlier',
      label: 'Earlier',
      rows: recentPast.map(pastRow),
      showAllPeriods: props.past.length > 3
    }
  ]
})

function relativePhrase(days: number, direction: 'upcoming' | 'ended'): string {
  if (days <= 0) {
    return 'today'
  }

  if (days === 1) {
    return direction === 'upcoming' ? 'tomorrow' : 'yesterday'
  }

  return direction === 'upcoming' ? `in ${days} days` : `${days} days ago`
}

function pluralDays(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

function durationLabel(minutes: number): string {
  if (minutes >= 1440 && minutes % 1440 === 0) {
    return pluralDays(minutes / 1440)
  }

  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60

  if (rest === 0) {
    return `${hours} h`
  }

  return hours === 0 ? `${rest} min` : `${hours} h ${rest} min`
}

function holidayLabel(holiday: Holiday): string {
  const date = formatDate(holiday.date)
  const name = holiday.name.trim()

  return name === '' ? `Holiday ${date}` : `${name} · ${date}`
}

function holidayChips(period: OnCallPeriod): HolidayChip[] {
  return (period.holidays ?? []).map((holiday, index) => ({
    key: `${holiday.date}-${index}`,
    label: holidayLabel(holiday)
  }))
}

function rowBase(period: OnCallPeriod) {
  return {
    period,
    date: formatDateBlock(period.startDateTime),
    range: `${formatDate(period.startDateTime)} – ${formatDate(period.endDateTime)}`,
    duration: durationLabel(minutesBetween(period.startDateTime, period.endDateTime)),
    holidays: holidayChips(period)
  }
}

function upcomingRow(period: OnCallPeriod, isNextHandover: boolean): TimelineRow {
  return {
    ...rowBase(period),
    past: false,
    isNext: isNextHandover,
    status: 'scheduled',
    detail: `${formatDateTime(period.startDateTime)} → ${formatDateTime(period.endDateTime)}`
  }
}

function pastRow(period: OnCallPeriod): TimelineRow {
  return {
    ...rowBase(period),
    past: true,
    isNext: false,
    status: 'past',
    detail: `Ended ${relativePhrase(daysBetween(period.endDateTime, props.now), 'ended')}`
  }
}
</script>

<template>
  <div
    class="app-welcome"
    data-test="welcome-timeline"
  >
    <div class="app-welcome__page">
      <header class="app-welcome__header">
        <div class="app-welcome__header-text">
          <h1 class="app-welcome__title">
            Off call
          </h1>
          <p class="app-welcome__subtitle">
            {{ headerSubtitle }}
          </p>
        </div>
        <div class="app-welcome__actions">
          <AppButton
            variant="primary"
            icon="create"
            @click="openCreate"
          >
            New period
          </AppButton>
          <AppButton
            variant="secondary"
            icon="browse"
            to="/periods"
          >
            Browse periods
          </AppButton>
        </div>
      </header>

      <section
        class="app-welcome__timeline"
        aria-label="On-call timeline"
      >
        <div
          class="app-welcome__now"
          data-test="welcome-today"
        >
          <span class="app-welcome__date">
            <span class="app-welcome__weekday">{{ todayBlock.weekday }}</span>
            <span class="app-welcome__day">{{ todayBlock.day }}</span>
            <span class="app-welcome__month">{{ todayBlock.month }}</span>
          </span>
          <span class="app-welcome__rail">
            <span
              class="app-welcome__dot app-welcome__dot--now"
              aria-hidden="true"
            />
          </span>
          <span class="app-welcome__now-content">
            <span class="app-welcome__now-label">Today <span class="app-welcome__now-time">· {{ formatDateTime(now) }}</span></span>
            <span class="app-welcome__now-note">{{ todayNote }}</span>
          </span>
        </div>

        <div
          v-if="!hasUpcoming"
          class="app-welcome__empty"
          data-test="welcome-no-upcoming"
        >
          <div class="app-empty">
            <p class="app-empty__title">
              No upcoming periods
            </p>
            <p class="app-empty__description">
              Nothing is scheduled after today. Create the next handover and it will show up here.
            </p>
            <div class="app-empty__actions">
              <AppButton
                variant="primary"
                icon="create"
                @click="openCreate"
              >
                New period
              </AppButton>
            </div>
          </div>
        </div>

        <section
          v-for="section in sections"
          :key="section.key"
        >
          <h2 class="app-welcome__heading">
            {{ section.label }}
          </h2>
          <ol class="app-welcome__list">
            <li
              v-for="row in section.rows"
              :key="row.period.id"
            >
              <RouterLink
                class="app-welcome__item"
                :class="{ 'app-welcome__item--past': row.past }"
                :to="{ name: 'period', params: { id: row.period.id } }"
                :data-test="row.past ? 'welcome-past-period' : 'welcome-upcoming-period'"
              >
                <span class="app-welcome__date">
                  <span class="app-welcome__weekday">{{ row.date.weekday }}</span>
                  <span class="app-welcome__day">{{ row.date.day }}</span>
                  <span class="app-welcome__month">{{ row.date.month }}</span>
                </span>
                <span class="app-welcome__rail">
                  <span
                    class="app-welcome__dot"
                    :class="{
                      'app-welcome__dot--next': row.isNext,
                      'app-welcome__dot--past': row.past
                    }"
                    aria-hidden="true"
                  />
                </span>
                <span class="app-welcome__content">
                  <span class="app-welcome__top">
                    <span class="app-welcome__range">{{ row.range }}</span>
                    <OnCallPeriodStatusBadge :status="row.status" />
                    <AppBadge
                      v-if="row.period.imported"
                      tone="neutral"
                    >
                      incident.io
                    </AppBadge>
                  </span>
                  <span class="app-welcome__meta">
                    <template v-if="row.isNext">
                      <span class="app-welcome__meta-label">Next handover</span>
                      <span
                        class="app-welcome__sep"
                        aria-hidden="true"
                      >·</span>
                    </template>
                    <span>{{ row.detail }}</span>
                    <span
                      class="app-welcome__sep"
                      aria-hidden="true"
                    >·</span>
                    <span>{{ row.duration }}</span>
                    <template
                      v-for="holiday in row.holidays"
                      :key="holiday.key"
                    >
                      <span
                        class="app-welcome__sep"
                        aria-hidden="true"
                      >·</span>
                      <AppBadge tone="neutral">
                        <AppIcon name="holiday" />
                        {{ holiday.label }}
                      </AppBadge>
                    </template>
                  </span>
                </span>
                <span
                  class="app-welcome__chevron"
                  aria-hidden="true"
                >
                  <AppIcon name="chevronRight" />
                </span>
              </RouterLink>
            </li>
          </ol>
          <RouterLink
            v-if="section.showAllPeriods"
            class="app-welcome__all"
            to="/periods"
            data-test="welcome-all-periods"
          >
            All periods
            <AppIcon name="forward" />
          </RouterLink>
        </section>
      </section>
    </div>
  </div>
</template>
