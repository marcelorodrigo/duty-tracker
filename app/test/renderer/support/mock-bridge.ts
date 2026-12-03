import { vi, type Mock } from 'vitest'
import type { OperationName } from '../../../src/contract/operations'
import type { ErrorCode, FieldIssue, Result } from '../../../src/contract/result'
import { installOperationsBridge } from './bridge'

export type BridgeHandler = (payload: unknown) => Result<unknown>

/**
 * Installs a bridge that answers the operations a test names and rejects the rest. The bridge is
 * built by the real `createBridge`, so a channel the contract does not declare has no method to
 * call, exactly as in the window.
 */
export function installMockBridge(answers: Partial<Record<OperationName, BridgeHandler>>): void {
  installOperationsBridge((channel, payload) => {
    const handler = answers[channel]

    return handler
      ? Promise.resolve(handler(payload))
      : Promise.reject(new Error(`the renderer stub does not answer ${channel}`))
  })
}

export function success<Data>(data: Data): Result<Data> {
  return { ok: true, data }
}

export function failure(
  code: ErrorCode,
  message: string,
  details?: FieldIssue[]
): Result<never> {
  return details === undefined
    ? { ok: false, error: { code, message } }
    : { ok: false, error: { code, message, details } }
}

/** A handler that records what it was called with while answering `answer`. */
export function recording(answer: Result<unknown>): Mock<BridgeHandler> {
  return vi.fn<BridgeHandler>(() => answer)
}
