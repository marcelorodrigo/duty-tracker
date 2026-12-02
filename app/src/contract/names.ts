import type { OperationName } from './operations'

/**
 * The channel list as data. The preload builds its bridge from this array and must not import the
 * schemas (and with them zod), so the list is written out here and `operations.test.ts` fails the
 * moment it and `operations` disagree.
 */
export const operationNames = ['profile:get'] as const satisfies readonly OperationName[]
