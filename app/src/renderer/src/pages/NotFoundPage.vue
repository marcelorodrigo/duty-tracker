<script setup lang="ts">
import AppButton from '~/components/AppButton.vue'
import AppIcon from '~/components/AppIcon.vue'

/**
 * The address no screen answers (#609): a dead link, or a stale one the route map deleted. It is a
 * route inside the shell, so the source list survives it and the reader can still reach a
 * destination — the panel offers the one way back rather than a second wallet of links.
 *
 * The glyph is the vocabulary's `notFound` and the title is the `h1` the route map names, because
 * this is a destination and not an empty state inside one.
 */
</script>

<template>
  <div class="app-page">
    <div class="app-empty">
      <AppIcon
        name="notFound"
        :size="32"
      />
      <h1 class="app-empty__title">
        Page not found
      </h1>
      <p class="app-empty__description">
        The page you're looking for doesn't exist or has been moved.
      </p>
      <div class="app-empty__actions">
        <AppButton
          to="/"
          icon="back"
        >
          Go to Dashboard
        </AppButton>
      </div>
    </div>
  </div>
</template>
