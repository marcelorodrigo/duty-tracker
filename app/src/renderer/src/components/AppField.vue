<script setup lang="ts">
import { Field, FieldDescription, FieldError, FieldLabel } from '@ui-sdk/vue/field'
import { cloneVNode, defineComponent, useSlots } from 'vue'

/**
 * The app's one labelled control (#601), from the `field` parts. It owns the label, the optional
 * description and the inline error, so a screen never composes a `FieldError` itself or invents a
 * message style. The control is the default slot; the message is `#error`.
 *
 * `name` names the control under the design contract, so the wrapper puts it on the control as both
 * its `id` and its submitted name. The field wires the label's `for`, the description and the
 * error's `aria-describedby`, and `invalid` marks the control `aria-invalid`.
 */
const props = withDefaults(
  defineProps<{
    label: string
    description?: string
    name: string
    invalid?: boolean
  }>(),
  {
    description: undefined,
    invalid: false
  }
)

const slots = useSlots()

// The part's label points at whatever control the field adopts. The contract says the wrapper's
// `name` is that control's id, so the slotted node is cloned with it before the field sees it.
const Control = defineComponent({
  name: 'AppFieldControl',
  setup() {
    return () =>
      (slots.default?.() ?? []).map((node) =>
        cloneVNode(node, { id: props.name, name: props.name })
      )
  }
})
</script>

<template>
  <Field
    class="app-field"
    :name="name"
    :invalid="invalid ? true : undefined"
  >
    <FieldLabel class="app-field__label">
      {{ label }}
    </FieldLabel>
    <Control />
    <FieldDescription
      v-if="description"
      class="app-field__description"
    >
      {{ description }}
    </FieldDescription>
    <FieldError
      v-if="$slots.error"
      class="app-field__error"
    >
      <slot name="error" />
    </FieldError>
  </Field>
</template>
