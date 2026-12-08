<script setup lang="ts">
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from '@ui-sdk/vue/dialog'

/**
 * The app's one sheet (#602), built on the `dialog` parts and controlled through `v-model:open`.
 * It owns the surface and the title; the caller owns the body, the footer's actions and the words.
 * There is no close button here: the footer slot is where a caller puts its own, and Escape and the
 * backdrop are the part's.
 *
 * The four native behaviours are the part's, not the wrapper's: the focus trap, the inert
 * background, Escape and the backdrop, and focus return to whatever opened the sheet. `dismissible`
 * turns Escape and the backdrop off, which is the rule while a destructive confirmation is pending.
 *
 * Focus starts on the primary control because the part tries `autofocus` first: the caller marks the
 * control it wants focused with that attribute, so a body full of fields does not take the first
 * stop by accident.
 *
 * The geometry is a name, never a width: `default` is the period sheet (560 px) and `compact` the
 * incident sheet (480 px). The classes in `assets/css/app.css` are the only place those exist.
 */
const open = defineModel<boolean>('open', { default: false })

withDefaults(
  defineProps<{
    title: string
    dismissible?: boolean
    size?: 'default' | 'compact'
  }>(),
  {
    dismissible: true,
    size: 'default'
  }
)
</script>

<template>
  <Dialog
    v-model:open="open"
    :dismissible="dismissible"
  >
    <DialogBackdrop class="app-dialog__backdrop" />
    <DialogContent
      class="app-dialog"
      :data-size="size"
    >
      <DialogTitle class="app-dialog__title">
        {{ title }}
      </DialogTitle>
      <div class="app-dialog__body">
        <slot />
      </div>
      <footer
        v-if="$slots.footer"
        class="app-dialog__footer"
      >
        <slot name="footer" />
      </footer>
    </DialogContent>
  </Dialog>
</template>
