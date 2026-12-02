import { z } from 'zod'
import { engineerProfileSchema } from './profile'

/**
 * The named operations: one entry per IPC channel, each with the schemas both sides parse against.
 * The key is the channel name, and the preload turns `namespace:method` into a nested method — so
 * `profile:get` is `window.dutyTracker.profile.get()`.
 *
 * Nothing in this directory may import Electron or Node: the renderer compiles against it too, and
 * `.dependency-cruiser.cjs` fails the build if that ever changes.
 */
export const operations = {
  'profile:get': {
    input: z.void(),
    output: engineerProfileSchema
  }
} as const

export type OperationName = keyof typeof operations

export type OperationInput<Name extends OperationName> = z.output<
  (typeof operations)[Name]['input']
>

export type OperationOutput<Name extends OperationName> = z.output<
  (typeof operations)[Name]['output']
>

/**
 * The schemas of one operation, with the parsed types spelled out. The registry needs this shape
 * to hand a handler exactly the input its own schema produced.
 */
export type OperationSchemas<Name extends OperationName> = {
  readonly input: z.ZodType<OperationInput<Name>>
  readonly output: z.ZodType<OperationOutput<Name>>
}
