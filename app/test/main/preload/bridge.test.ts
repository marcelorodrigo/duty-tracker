import { describe, expect, it, vi } from 'vitest'
import type { DutyTrackerBridge } from '../../../src/contract/bridge'
import { operationNames } from '../../../src/contract/names'
import { createBridge } from '../../../src/preload/bridge'

/** The nested method paths the bridge actually has: `profile.get`, and so on. */
function methodPaths(bridge: DutyTrackerBridge): string[] {
  return Object.entries(bridge).flatMap(([namespace, group]) =>
    Object.keys(group).map((method) => `${namespace}.${method}`)
  )
}

describe('the preload bridge', () => {
  it('exposes the declared operations and nothing else', () => {
    const bridge = createBridge(vi.fn())

    expect(methodPaths(bridge).sort()).toEqual(
      operationNames.map((name) => name.replace(':', '.')).sort()
    )
    // The rejected generic dispatcher: a renderer holding `invoke` could name any channel the main
    // process happens to listen on, declared or not.
    expect(Object.keys(bridge)).not.toContain('invoke')
    expect(methodPaths(bridge)).not.toContain('invoke')
  })

  it('sends the channel it was built for, with the payload it was given', async () => {
    const invoke = vi.fn(async () => ({ ok: true, data: {} }))

    await createBridge(invoke).profile.get()

    expect(invoke).toHaveBeenCalledWith('profile:get', undefined)
  })

  it('hands the envelope back untouched, failure included', async () => {
    const answer = { ok: false, error: { code: 'INTERNAL', message: 'Nope.' } } as const
    const bridge = createBridge(async () => answer)

    await expect(bridge.profile.get()).resolves.toBe(answer)
  })

  it('is frozen, so page code cannot replace an operation with its own', () => {
    const bridge = createBridge(vi.fn())

    expect(Object.isFrozen(bridge)).toBe(true)
    expect(Object.isFrozen(bridge.profile)).toBe(true)
  })
})
