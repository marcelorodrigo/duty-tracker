<template>
  <UContainer>
    <div class="space-y-6 py-12 text-center">
      <UIcon
        name="i-lucide-file-question"
        class="text-muted mx-auto text-6xl"
      />

      <div class="space-y-2">
        <h1 class="text-2xl font-semibold text-highlighted">
          Page not found
        </h1>
        <p class="text-muted mx-auto max-w-md text-sm">
          The page you're looking for doesn't exist or has been moved.
        </p>
      </div>

      <UButton
        to="/"
        icon="i-lucide-arrow-left"
      >
        Go to Dashboard
      </UButton>
    </div>
  </UContainer>
</template>
