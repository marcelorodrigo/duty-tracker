import { z } from 'zod'

/**
 * The query every paginated operation takes, as the Java endpoints took it: `page` and `size` with
 * the binding's bounds (`page >= 0`, `1 <= size <= 100`), and `sort` as the free text
 * `PaginationSupport` parses.
 *
 * The defaults live in the use cases, not here, so each table's whitelist and page size stay in one
 * place (`usecase/pagination.ts` is the parser they share).
 */
export const pageQuerySchema = z
  .object({
    page: z.int().min(0).optional(),
    size: z.int().min(1).max(100).optional(),
    sort: z.string().optional()
  })
  .default({})
