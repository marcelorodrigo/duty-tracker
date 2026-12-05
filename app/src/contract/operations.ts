import { z } from 'zod'
import { calendarFeedPreviewSchema } from './calendar-feed'
import {
  compensationRateEditSchema,
  compensationRateInputSchema,
  compensationRateListSchema,
  compensationRateSchema
} from './compensation-rate'
import { earningsSchema, onCallDayEntriesSchema } from './earnings'
import {
  incidentEditSchema,
  incidentListQuerySchema,
  incidentListSchema,
  incidentLogSchema,
  incidentSchema
} from './incident'
import {
  holidaySchema,
  onCallPeriodListSchema,
  onCallPeriodSchema
} from './on-call-period'
import {
  legacyExportDocumentSchema,
  legacyImportInputSchema,
  legacyImportResultSchema
} from './legacy-export'
import { overtimeEntriesSchema } from './overtime'
import { pageQuerySchema } from './pagination'
import { onCallPeriodReportSchema } from './report'
import { engineerProfileInputSchema, engineerProfileSchema } from './profile'
import { setupStatusSchema } from './setup'
import { wallClockTimestamp } from './values'

/**
 * The named operations: one entry per IPC channel, each with the schemas both sides parse against.
 * The key is the channel name, and the preload turns `namespace:method` into a nested method — so
 * `profile:get` is `window.api.profile.get()`.
 *
 * Nothing in this directory may import Electron or Node: the renderer compiles against it too, and
 * `.dependency-cruiser.cjs` fails the build if that ever changes.
 */
export const operations = {
  'profile:create': {
    input: engineerProfileInputSchema,
    output: engineerProfileSchema
  },
  'profile:get': {
    input: z.void(),
    output: engineerProfileSchema
  },
  'profile:update': {
    input: engineerProfileInputSchema,
    output: engineerProfileSchema
  },
  'profile:delete': {
    input: z.void(),
    // The Java endpoint answered 204: the operation returns nothing, and the envelope says so.
    output: z.void()
  },
  // The renderer's one clock read (#500). The main process owns the clock (#488), so a screen asks
  // what the business wall clock says instead of calling `new Date()`: the home and past screens use
  // it to label a period scheduled, active or past.
  'clock:now': {
    input: z.void(),
    output: z.object({ now: wallClockTimestamp })
  },
  // The window's one clipboard write (#502): the MyHR sheet's text, put on the OS clipboard by the
  // main process, because a renderer permission is denied and Electron is not importable there. The
  // text is the payload rather than a period id: the sheet is a rendering of the report, and the
  // report screen is where its order and wording live.
  'clipboard:write': {
    input: z.object({ text: z.string().min(1) }),
    output: z.void()
  },
  // The first-run wizard (#504): whether the shell should show it, the write that records it ran, and
  // the reset that takes the record and the store back to the seed. The status is the store's, not a
  // remembered flag, so a reset makes the wizard due again on the next read.
  'setup:status': {
    input: z.void(),
    output: setupStatusSchema
  },
  'setup:complete': {
    input: z.void(),
    output: setupStatusSchema
  },
  'setup:reset': {
    input: z.void(),
    output: setupStatusSchema
  },
  'onCallPeriods:list': {
    input: pageQuerySchema,
    output: onCallPeriodListSchema
  },
  'onCallPeriods:get': {
    input: z.object({ id: z.int() }),
    output: onCallPeriodSchema
  },
  'onCallPeriods:create': {
    input: z.object({
      startDateTime: wallClockTimestamp,
      endDateTime: wallClockTimestamp
    }),
    output: onCallPeriodSchema
  },
  'onCallPeriods:update': {
    input: z.object({
      id: z.int(),
      startDateTime: wallClockTimestamp,
      endDateTime: wallClockTimestamp
    }),
    output: onCallPeriodSchema
  },
  'onCallPeriods:delete': {
    input: z.object({ id: z.int() }),
    // The Java endpoint answered 204: the operation returns nothing, and the envelope says so.
    output: z.void()
  },
  'onCallPeriods:getHolidays': {
    input: z.object({ id: z.int() }),
    // The Java endpoint answered a bare array of `HolidayResponse`, with no wrapper around it.
    output: z.array(holidaySchema)
  },
  'onCallPeriods:replaceHolidays': {
    input: z.object({ id: z.int(), holidays: z.array(holidaySchema) }),
    output: z.array(holidaySchema)
  },
  // `POST …/{id}/calculate`: the day entries of a period, and the shared first half of earnings.
  'onCallPeriods:calculate': {
    input: z.object({ id: z.int() }),
    output: onCallDayEntriesSchema
  },
  // `GET …/{id}/earnings`: the money view — standby lines, incident lines, the grand total.
  'onCallPeriods:getEarnings': {
    input: z.object({ id: z.int() }),
    output: earningsSchema
  },
  // `GET …/{id}/report`: the MyHR report — standby lines, holidays and grouped overtime lines.
  'onCallPeriods:getReport': {
    input: z.object({ id: z.int() }),
    output: onCallPeriodReportSchema
  },
  'incidents:log': {
    input: incidentLogSchema,
    output: incidentSchema
  },
  'incidents:list': {
    input: incidentListQuerySchema,
    output: incidentListSchema
  },
  'incidents:get': {
    input: z.object({ id: z.int() }),
    output: incidentSchema
  },
  // `POST …/incidents/{id}/calculate`: the incident's overtime segments and their allowance lines.
  'incidents:calculate': {
    input: z.object({ id: z.int() }),
    output: overtimeEntriesSchema
  },
  'incidents:update': {
    input: incidentEditSchema,
    output: incidentSchema
  },
  'incidents:delete': {
    input: z.object({ id: z.int() }),
    // The Java endpoint answered 204: the operation returns nothing, and the envelope says so.
    output: z.void()
  },
  'compensationRates:list': {
    input: pageQuerySchema,
    output: compensationRateListSchema
  },
  'compensationRates:create': {
    input: compensationRateInputSchema,
    output: compensationRateSchema
  },
  'compensationRates:update': {
    input: compensationRateEditSchema,
    output: compensationRateSchema
  },
  'compensationRates:delete': {
    input: z.object({ id: z.int() }),
    // The Java endpoint answered 204: the operation returns nothing, and the envelope says so.
    output: z.void()
  },
  // `GET /api/v1/calendar-feed/preview`: the feed the profile names, fetched and parsed here.
  'calendarFeed:preview': {
    input: z.void(),
    output: calendarFeedPreviewSchema
  },
  // `GET /api/v1/export`: the whole state in the legacy export's wire format, as text.
  'migration:export': {
    input: z.void(),
    output: legacyExportDocumentSchema
  },
  // The Java app's missing half: the same document read back, all-or-nothing (#498).
  'migration:import': {
    input: legacyImportInputSchema,
    output: legacyImportResultSchema
  },
  // The self-updater's one operation (#507). The banner's "Restart to update" calls this; main
  // swaps the staged bundle and quits, so the answer is only that the swap was started.
  'update:restart': {
    input: z.void(),
    output: z.void()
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
