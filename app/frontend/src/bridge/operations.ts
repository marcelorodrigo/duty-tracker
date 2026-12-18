import { ClockService } from '../../bindings/github.com/marcelorodrigo/duty-tracker/app/internal/ipc/index.js'
import type { ClockNowResponse } from '../../bindings/github.com/marcelorodrigo/duty-tracker/app/internal/contract/index.js'

/**
 * The operations the Go services currently answer, mapped to their generated Wails binding
 * functions. One entry per operation: the compiler rejects an operation added to the signature
 * table without a mapping, a mapping to a renamed/changed generated method, and an extra key.
 *
 * Later vertical slices add their operations and generated models here; until the switch PR the
 * Electron preload remains the packaged bridge.
 */
type GeneratedOperationSignatures = {
  readonly 'clock:now': () => Promise<ClockNowResponse>
}

export type WailsOperationName = keyof GeneratedOperationSignatures

export const wailsOperations = {
  'clock:now': ClockService.Now
} satisfies GeneratedOperationSignatures

export type WailsOperationInput<Name extends WailsOperationName> =
  Parameters<GeneratedOperationSignatures[Name]> extends [infer Input, ...unknown[]]
    ? Input
    : void

export type WailsOperationOutput<Name extends WailsOperationName> = Awaited<
  ReturnType<GeneratedOperationSignatures[Name]>
>
