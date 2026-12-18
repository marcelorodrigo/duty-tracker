import { Events } from '@wailsio/runtime'
import { AppUpdate } from '../../bindings/events/index.js'
import type { UpdateStatus } from '~/contract/updates'

export type UpdateListener = (status: UpdateStatus) => void

/**
 * Subscribes to Go's typed `app:update` event. The generated event constant and the
 * `CustomEvents` augmentation make the event name and payload type compile-checked; the returned
 * function unsubscribes.
 */
export function subscribeUpdates(listener: UpdateListener): () => void {
  return Events.On(AppUpdate, (event) => {
    listener(event.data)
  })
}
