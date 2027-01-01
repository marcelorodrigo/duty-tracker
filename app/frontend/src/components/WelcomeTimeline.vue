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
  formatMonthYear
} from '~/utils/dates'

/**
 * `Current` when no period is in progress: the off-call welcome screen (Option C, the agenda
 * timeline). It answers "when is the next handover?" and "what did I just finish?" while the
 * ledger keeps the complete history.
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

interface UpcomingRow {
  period: OnCallPeriod
  date: ReturnType<typeof formatDateBlock>
  range: string
  handover: string
  duration: string
  holidays: HolidayChip[]
  next: boolean
}

interface PastRow {
  period: OnCallPeriod
  date: ReturnType<typeof formatDateBlock>
  range: string
  ended: string
  duration: string
  holidays: HolidayChip[]
}

interface MonthGroup {
  key: string
  label: string
  rows: UpcomingRow[]
}

const nextPeriod = computed<OnCallPeriod | null>(() => props.upcoming[0] ?? null)

const todayDate = computed(() => formatDateBlock(props.now))

const headerSubtitle = computed(() => {
  const next = nextPeriod.value

  if (next === null) {
    return 'No on-call period is in progress. Nothing is scheduled yet.'
  }

  return `No on-call period is in progress. Next handover ${formatDateTime(next.startDateTime)} — ${relativeStart(next.startDateTime)}.`
})

const todayNote = computed(() => {
  const next = nextPeriod.value

  if (next === null) {
    return 'No upcoming handover'
  }

  const days = daysBetween(props.now, next.startDateTime)

  return days <= 0 ? 'Next handover today' : `${pluralDays(days)} off call before the next handover`
})

const groups = computed<MonthGroup[]>(() => {
  const byMonth = new Map<string, MonthGroup>()
  let next = true

  for (const period of props.upcoming) {
    const key = period.startDateTime.slice(0, 7)
    let group = byMonth.get(key)

    if (group === undefined) {
      group = { key, label: formatMonthYear(period.startDateTime), rows: [] }
      byMonth.set(key, group)
    }

    group.rows.push(upcomingRow(period, next))
    next = false
  }

  return [...byMonth.values()]
})

const recentPast = computed(() => props.past.slice(0, 3).map(pastRow))

const hasMorePast = computed(() => props.past.length > 3)

function relativeStart(timestamp: string): string {
  const days = daysBetween(props.now, timestamp)

  if (days <= 0) {
    return 'today'
  }

  if (days === 1) {
    return 'tomorrow'
  }

  return `in ${days} days`
}

function endedAgo(timestamp: string): string {
  const days = daysBetween(timestamp, props.now)

  if (days <= 0) {
    return 'today'
  }

  if (days === 1) {
    return 'yesterday'
  }

  return `${days} days ago`
}

function pluralDays(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`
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

function upcomingRow(period: OnCallPeriod, next: boolean): UpcomingRow {
  return {
    period,
    date: formatDateBlock(period.startDateTime),
    range: `${formatDate(period.startDateTime)} – ${formatDate(period.endDateTime)}`,
    handover: `${formatDateTime(period.startDateTime)} → ${formatDateTime(period.endDateTime)}`,
    duration: pluralDays(daysBetween(period.startDateTime, period.endDateTime)),
    holidays: holidayChips(period),
    next
  }
}

function pastRow(period: OnCallPeriod): PastRow {
  return {
    period,
    date: formatDateBlock(period.startDateTime),
    range: `${formatDate(period.startDateTime)} – ${formatDate(period.endDateTime)}`,
    ended: `Ended ${endedAgo(period.endDateTime)}`,
    duration: pluralDays(daysBetween(period.startDateTime, period.endDateTime)),
    holidays: holidayChips(period)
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
            <span class="app-welcome__weekday">{{ todayDate.weekday }}</span>
            <span class="app-welcome__day">{{ todayDate.day }}</span>
            <span class="app-welcome__month">{{ todayDate.month }}</span>
          </span>
          <span class="app-welcome__rail">
            <span class="app-welcome__dot app-welcome__dot--now" />
          </span>
          <span class="app-welcome__now-content">
            <span class="app-welcome__now-label">Today <span class="app-welcome__now-time">· {{ formatDateTime(now) }}</span></span>
            <span class="app-welcome__now-note">{{ todayNote }}</span>
          </span>
        </div>

        <section
          v-for="group in groups"
          :key="group.key"
          class="app-welcome__group"
        >
          <h2 class="app-welcome__heading">
            {{ group.label }}
          </h2>
          <ol class="app-welcome__list">
            <li
              v-for="row in group.rows"
              :key="row.period.id"
            >
              <RouterLink
                class="app-welcome__item"
                :class="{ 'app-welcome__item--next': row.next }"
                :to="{ name: 'period', params: { id: row.period.id } }"
                data-test="welcome-upcoming-period"
              >
                <span class="app-welcome__date">
                  <span class="app-welcome__weekday">{{ row.date.weekday }}</span>
                  <span class="app-welcome__day">{{ row.date.day }}</span>
                  <span class="app-welcome__month">{{ row.date.month }}</span>
                </span>
                <span class="app-welcome__rail">
                  <span
                    class="app-welcome__dot"
                    :class="{ 'app-welcome__dot--next': row.next }"
                  />
                </span>
                <span class="app-welcome__content">
                  <span class="app-welcome__top">
                    <span class="app-welcome__range">{{ row.range }}</span>
                    <OnCallPeriodStatusBadge status="scheduled" />
                    <AppBadge
                      v-if="row.period.imported"
                      tone="neutral"
                    >
                      incident.io
                    </AppBadge>
                  </span>
                  <span class="app-welcome__meta">
                    <template v-if="row.next">
                      <span class="app-welcome__meta-label">Next handover</span>
                      <span
                        class="app-welcome__sep"
                        aria-hidden="true"
                      >·</span>
                    </template>
                    <span>{{ row.handover }}</span>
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
        </section>

        <div
          v-if="groups.length === 0"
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
          v-if="recentPast.length > 0"
          class="app-welcome__group app-welcome__group--past"
        >
          <h2 class="app-welcome__heading">
            Earlier
          </h2>
          <ol class="app-welcome__list">
            <li
              v-for="row in recentPast"
              :key="row.period.id"
            >
              <RouterLink
                class="app-welcome__item app-welcome__item--past"
                :to="{ name: 'period', params: { id: row.period.id } }"
                data-test="welcome-past-period"
              >
                <span class="app-welcome__date">
                  <span class="app-welcome__weekday">{{ row.date.weekday }}</span>
                  <span class="app-welcome__day">{{ row.date.day }}</span>
                  <span class="app-welcome__month">{{ row.date.month }}</span>
                </span>
                <span class="app-welcome__rail">
                  <span class="app-welcome__dot app-welcome__dot--past" />
                </span>
                <span class="app-welcome__content">
                  <span class="app-welcome__top">
                    <span class="app-welcome__range">{{ row.range }}</span>
                    <OnCallPeriodStatusBadge status="past" />
                    <AppBadge
                      v-if="row.period.imported"
                      tone="neutral"
                    >
                      incident.io
                    </AppBadge>
                  </span>
                  <span class="app-welcome__meta">
                    <span>{{ row.ended }}</span>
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
            v-if="hasMorePast"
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
