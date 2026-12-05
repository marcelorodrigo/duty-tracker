import type { OperationHandlers } from '.'
import { parseCalendarFeed } from '../domain/calendar-feed'
import type { Clock } from '../domain/clock'
import { formatLocalDateTime } from '../domain/local-date-time'
import type { CalendarFeedGateway } from '../gateway/calendar-feed'
import type { ClipboardWriter } from '../gateway/clipboard'
import type { Store } from '../store'
import { previewCalendarFeed } from '../usecase/calendar-feed/preview'
import { createCompensationRate } from '../usecase/compensation-rate/create'
import { deleteCompensationRate } from '../usecase/compensation-rate/delete'
import { listCompensationRates } from '../usecase/compensation-rate/list'
import { updateCompensationRate } from '../usecase/compensation-rate/update'
import { calculateIncidentOvertime } from '../usecase/incident/calculate'
import { deleteIncident } from '../usecase/incident/delete'
import { getIncident } from '../usecase/incident/get'
import { listIncidents } from '../usecase/incident/list'
import { logIncident } from '../usecase/incident/log'
import { updateIncident } from '../usecase/incident/update'
import { exportLegacyExport } from '../usecase/legacy-export/export'
import { importLegacyExport } from '../usecase/legacy-export/import'
import { createOnCallPeriod } from '../usecase/on-call-period/create'
import { calculateDayEntries } from '../usecase/on-call-period/day-entries'
import { deleteOnCallPeriod } from '../usecase/on-call-period/delete'
import { calculateEarnings } from '../usecase/on-call-period/earnings'
import { getOnCallPeriod } from '../usecase/on-call-period/get'
import { getHolidays } from '../usecase/on-call-period/get-holidays'
import { listOnCallPeriods } from '../usecase/on-call-period/list'
import { replaceHolidays } from '../usecase/on-call-period/replace-holidays'
import { generatePeriodReport } from '../usecase/on-call-period/report'
import { updateOnCallPeriod } from '../usecase/on-call-period/update'
import { createProfile } from '../usecase/profile/create'
import { deleteProfile } from '../usecase/profile/delete'
import { getProfile } from '../usecase/profile/get'
import { updateProfile } from '../usecase/profile/update'
import { completeSetup } from '../usecase/setup/complete'
import { resetSetup } from '../usecase/setup/reset'
import { noUpdateService, type UpdateService } from '../updater/service'
import { setupStatus } from '../usecase/setup/status'

/**
 * The operations this build answers, each wired to the use case that implements it. `OperationHandlers`
 * makes the compiler reject a missing operation, and the registry only ever listens on the contract's
 * channel names.
 *
 * The clock is a parameter rather than a `systemClock()` default, so the only un-frozen clock in the
 * app is the one `platform/app.ts` hands over and every test can say what "now" is. The calendar
 * feed gateway is a parameter for the same reason: no suite should reach the network to prove a
 * channel, and the composition root is where the real one is chosen. The clipboard writer is the
 * third: the real one is Electron's, so it cannot be imported here at all.
 */
export function createHandlers(
  store: Store,
  clock: Clock,
  calendarFeed: CalendarFeedGateway,
  clipboard: ClipboardWriter,
  updates: UpdateService = noUpdateService()
): OperationHandlers {
  return {
    'profile:create': createProfile(store.profile, clock),
    'profile:get': getProfile(store.profile),
    'profile:update': updateProfile(store.profile),
    'profile:delete': deleteProfile(store.profile),
    // The window's one clock read: the answer is the injected clock's minute in Amsterdam, the same
    // text a stored timestamp carries (#500).
    'clock:now': () => ({ now: formatLocalDateTime(clock.now()) }),
    // The one way the window can put text on the OS clipboard (#502): the renderer holds no
    // clipboard, so the MyHR sheet travels here and the platform's writer puts it down.
    'clipboard:write': async ({ text }) => {
      await clipboard(text)
    },
    // The first-run wizard (#504): the store answers whether it is due, records the minute it was
    // dealt with, and goes back to the seed when the data screen asks it to. No input, because the one
    // thing a caller could say — "skip" — is the same write as finishing.
    'setup:status': setupStatus(store.setup, store.state),
    'setup:complete': completeSetup(store.setup, clock, store.state),
    'setup:reset': resetSetup(store.setup, store.state),
    'onCallPeriods:list': listOnCallPeriods(store.periods, store.holidays),
    'onCallPeriods:get': getOnCallPeriod(store.periods, store.holidays),
    'onCallPeriods:create': createOnCallPeriod(store.periods, clock),
    // The update writes a range and prunes the holidays it no longer covers, so the use case gets the
    // store's transaction: the two land together or not at all.
    'onCallPeriods:update': updateOnCallPeriod(store.periods, store.holidays, store.database),
    'onCallPeriods:delete': deleteOnCallPeriod(store.periods),
    // The replace's delete and insert are one transaction inside the repository, so the use case
    // hands it the set and nothing else.
    'onCallPeriods:getHolidays': getHolidays(store.periods, store.holidays),
    'onCallPeriods:replaceHolidays': replaceHolidays(store.periods, store.holidays),
    // The two calculations read the period, its holidays, the one profile, its incidents and the
    // rate table, and write nothing: the golden fixtures replay them through these two channels.
    'onCallPeriods:calculate': calculateDayEntries(store.periods, store.holidays, store.profile),
    'onCallPeriods:getEarnings': calculateEarnings(
      store.periods,
      store.holidays,
      store.profile,
      store.incidents,
      store.rates
    ),
    // The report composes both calculations: the day entries, then the overtime of every incident
    // grouped into MyHR lines. Every read happens once per period.
    'onCallPeriods:getReport': generatePeriodReport(
      store.periods,
      store.holidays,
      store.profile,
      store.incidents,
      store.rates
    ),
    // The incident operations read the period only to prove it exists and to bound the window, so
    // they get the two repositories they need and the clock that stamps a new row.
    'incidents:log': logIncident(store.periods, store.incidents, clock),
    'incidents:list': listIncidents(store.incidents),
    'incidents:get': getIncident(store.incidents),
    // Java's `loadContext`: the profile, the period's holidays and the allowance table are read once
    // here for the one incident, and the batch seam (`loadOvertimeContext`) reads them once per period.
    'incidents:calculate': calculateIncidentOvertime(
      store.incidents,
      store.profile,
      store.holidays,
      store.rates
    ),
    'incidents:update': updateIncident(store.incidents, store.periods, clock),
    'incidents:delete': deleteIncident(store.incidents),
    'compensationRates:list': listCompensationRates(store.rates),
    'compensationRates:create': createCompensationRate(store.rates),
    'compensationRates:update': updateCompensationRate(store.rates),
    'compensationRates:delete': deleteCompensationRate(store.rates),
    // The feed is fetched in the main process and parsed by the ported parser; the profile's URL is
    // the only input, as the Java endpoint had no body.
    'calendarFeed:preview': previewCalendarFeed(store.profile, clock, calendarFeed, parseCalendarFeed),
    // The legacy export document: written from the whole state, and read back all-or-nothing. The
    // export reads the clock for `exportedAt`; the import writes in one transaction inside the store.
    'migration:export': exportLegacyExport(store.state, clock),
    'migration:import': importLegacyExport(store.state),
    // The window's half of the updater (#507): main staged and verified the bundle, and the banner
    // asks for the swap. The service writes the detached script and quits, so this returns before
    // the process ends.
    'update:restart': () => {
      updates.restart()
    }
  }
}
