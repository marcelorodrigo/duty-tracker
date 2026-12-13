import { describe, expect, it } from 'vitest'
import { operationNames } from '../../../src/contract/names'

describe('the operation contract', () => {
  // Agreement between `operationNames` and `operations` is the compiler's job now: `names.ts`
  // defines `OperationName` from the list, and `operations.ts` must satisfy `Record<OperationName, …>`
  // — a name with no schemas, or schemas no name lists, fails `pnpm typecheck`.

  it('names each operation namespace:method, which is how the bridge nests it', () => {
    for (const name of operationNames) {
      expect(name).toMatch(/^[a-z][a-zA-Z]*:[a-z][a-zA-Z]*$/)
    }
  })
})
