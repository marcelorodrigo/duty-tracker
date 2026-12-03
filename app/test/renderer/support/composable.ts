import { PiniaColada } from '@pinia/colada'
import { createPinia } from 'pinia'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'

export interface ComposableHost<Result> {
  result: Result
  wrapper: VueWrapper
}

/**
 * Runs a composable in a real component setup with Pinia and Pinia Colada installed, which is what
 * `useQuery`/`useMutation` need. The wrapper is returned so a test can unmount it and let a pending
 * effect scope settle.
 */
export async function withComposable<Result>(
  composable: () => Result
): Promise<ComposableHost<Result>> {
  let result: Result | undefined

  const wrapper = mount(
    defineComponent({
      setup() {
        result = composable()

        return () => h('div')
      }
    }),
    { global: { plugins: [createPinia(), PiniaColada] } }
  )

  await flushPromises()

  return { result: result as Result, wrapper }
}
