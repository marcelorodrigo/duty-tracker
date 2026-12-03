import { z } from 'zod'
import { pageQueryShape } from './pagination'
import { apiTimestamp, wallClockTimestamp } from './values'

/**
 * The incident as the window sees it: the Java `IncidentResponse` and its `IncidentListResponse`,
 * field for field, so a golden fixture compares against the same shape the port answers with.
 *
 * An incident never carries its period's holidays, and a period never carries its incidents: the two
 * are separate operations, as they were separate endpoints. Timestamps leave in the API's own text
 * (seconds written), because the store keeps the minute and this is the boundary where the two
 * forms meet (`domain/api-timestamp.ts`).
 */

/** `IncidentResponse`: one incident, with the period it was logged against. */
export const incidentSchema = z.object({
  id: z.int(),
  onCallPeriodId: z.int(),
  name: z.string(),
  /** `'YYYY-MM-DDTHH:MM:SS'`: the Java API's text, formatted from the store's minute. */
  startDateTime: apiTimestamp,
  endDateTime: apiTimestamp,
  /** When the row was written, at the store's minute precision. */
  createdAt: apiTimestamp
})

export type Incident = z.infer<typeof incidentSchema>

/** `IncidentListResponse`: one page of incidents plus the arithmetic that produced it. */
export const incidentListSchema = z.object({
  content: z.array(incidentSchema),
  /** Zero-based, as Spring Data and the Java `PageResult` have it. */
  page: z.int().min(0),
  size: z.int().min(1),
  totalElements: z.int().min(0),
  /** `0` for an empty table, as `Page.getTotalPages()` answers. */
  totalPages: z.int().min(0)
})

export type IncidentList = z.infer<typeof incidentListSchema>

/**
 * What `incidents:log` accepts: the Java `LogIncidentRequest`. The name and the two dates are
 * required fields here because the Java binding was `@NotNull` on the dates, and its validator
 * answered a blank name itself — that rule stays in the domain, where its message does.
 */
export const incidentLogSchema = z.object({
  onCallPeriodId: z.int(),
  name: z.string(),
  startDateTime: wallClockTimestamp,
  endDateTime: wallClockTimestamp
})

export type IncidentLogInput = z.infer<typeof incidentLogSchema>

/**
 * What `incidents:update` accepts: the Java `UpdateIncidentBody` plus the id the path carried. The
 * period is not a field — an incident cannot move between periods, as Java could not move it.
 */
export const incidentEditSchema = z.object({
  id: z.int(),
  name: z.string(),
  startDateTime: wallClockTimestamp,
  endDateTime: wallClockTimestamp
})

export type IncidentEdit = z.infer<typeof incidentEditSchema>

/**
 * The list query: the pagination every table takes, plus the Java `onCallPeriodId` filter, which is
 * optional and, when absent, lists every incident in the store.
 */
export const incidentListQuerySchema = z
  .object({
    onCallPeriodId: z.int().nullish(),
    ...pageQueryShape
  })
  .default({})

export type IncidentListQuery = z.infer<typeof incidentListQuerySchema>
