<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { CalendarFeedPreview } from '../../../contract/calendar-feed'
import { api } from '../api'

/**
 * The temporary debug route #497 is demonstrated through (the epic's rule: a slice is provable until
 * the real screens land). It reads the profile for its feed URL and calls `calendarFeed:preview`
 * over the real bridge, so a launch proves the whole chain — preload, registry, use case, gateway,
 * parser — and not only the parser's tests. #505 replaces it with the preview screen.
 *
 * The URL itself is set on the profile settings screen (`#/settings/profile`); a blank one there
 * clears it, which is what this page reports as "configure a feed first".
 */

const feedUrl = ref<string | null>(null)
const preview = ref<CalendarFeedPreview | null>(null)
const answer = ref('')
const previewing = ref(false)

async function readProfile(): Promise<void> {
  const result = await api().profile.get()

  feedUrl.value = result.ok ? result.data.calendarFeedUrl : null
}

async function fetchPreview(): Promise<void> {
  // One request at a time: a second click would race the first answer, and the slower one would
  // overwrite the newer state. The button is disabled too, but the guard is what makes it true.
  if (previewing.value) {
    return
  }

  previewing.value = true

  try {
    const result = await api().calendarFeed.preview()

    answer.value = JSON.stringify(result, null, 2)
    preview.value = result.ok ? result.data : null
  } finally {
    previewing.value = false
  }
}

onMounted(readProfile)
</script>

<template>
  <div class="mx-auto flex max-w-3xl flex-col gap-4 p-8">
    <h1 class="text-highlighted text-2xl font-semibold">
      Calendar feed debug
    </h1>
    <p class="text-muted text-sm">
      Temporary route: the preview operation over the real IPC bridge. It fetches the profile's
      incident.io feed in the main process and parses it here. Set the feed URL on the profile debug
      route; all-day events and sub-daily recurrences are dropped, and the window is the year behind
      and the ten years ahead.
    </p>

    <div class="flex items-center gap-3 text-sm">
      <UButton
        color="neutral"
        label="Refresh profile"
        @click="readProfile()"
      />
      <UButton
        data-test="preview"
        label="Preview feed"
        :disabled="previewing"
        :loading="previewing"
        @click="fetchPreview()"
      />
      <span
        class="text-muted"
        data-test="feed-url"
      >{{ feedUrl ?? 'No feed URL configured' }}</span>
    </div>

    <template v-if="preview !== null">
      <section
        v-for="list in [
          { title: 'Upcoming', events: preview.upcoming },
          { title: 'Past', events: preview.past }
        ]"
        :key="list.title"
        class="flex flex-col gap-2"
      >
        <h2 class="text-highlighted text-lg font-semibold">
          {{ list.title }} ({{ list.events.length }})
        </h2>
        <p
          v-if="list.events.length === 0"
          class="text-muted text-sm"
          :data-test="`empty-${list.title.toLowerCase()}`"
        >
          Nothing in this list.
        </p>
        <table
          v-else
          class="w-full text-left text-sm"
          :data-test="`events-${list.title.toLowerCase()}`"
        >
          <thead class="text-muted">
            <tr>
              <th>Start</th>
              <th>End</th>
              <th>Summary</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(event, index) in list.events"
              :key="`${event.startDateTime}-${event.summary}-${index}`"
            >
              <td>{{ event.startDateTime }}</td>
              <td>{{ event.endDateTime }}</td>
              <td>{{ event.summary }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>

    <pre
      v-if="answer !== ''"
      data-test="answer"
      class="bg-elevated/50 overflow-auto rounded-md p-4 text-xs"
    >{{ answer }}</pre>
  </div>
</template>
