import { AppError, type FieldIssue } from '../../contract/result'

/**
 * The Java exception set, one class per exception, each carrying the `ErrorCode` it becomes on the
 * IPC boundary. The classes are the ones in `domain/exceptions` of the Java tree, minus
 * `InvalidHolidaySuggestionRangeException`: holiday suggestions were removed with their endpoint
 * (#473), so nothing can raise it. `HolidayDateOutOfPeriodError` is the one class the Java tree does
 * not have, and its comment says why (#492).
 *
 * The messages are the Java messages, because the golden fixtures and the migration guide quote
 * them. Where Java had a no-argument constructor the message is fixed here too; where it took one,
 * the caller supplies it, exactly as the validators did.
 *
 * Every one of these is an `AppError`, so `src/main/ipc` turns it into its code instead of logging it
 * as an unexpected failure and answering `INTERNAL`.
 */
export class ProfileAlreadyExistsError extends AppError {
  constructor(message = 'An engineer profile already exists') {
    super('PROFILE_ALREADY_EXISTS', message)
  }
}

export class ProfileNotFoundError extends AppError {
  constructor(message = 'No engineer profile found to delete') {
    super('PROFILE_MISSING', message)
  }
}

export class InvalidProfileError extends AppError {
  constructor(message: string, field?: string) {
    super('INVALID_PROFILE', message, fieldDetails(field, message))
  }
}

export class InvalidHourlyRateError extends AppError {
  constructor(message = 'Hourly rate must be greater than 1', field?: string) {
    super('INVALID_HOURLY_RATE', message, fieldDetails(field, message))
  }
}

export class InvalidStandbyPercentageError extends AppError {
  constructor(message: string, field?: string) {
    super('INVALID_STANDBY_PERCENTAGE', message, fieldDetails(field, message))
  }
}

export class InvalidOnCallPeriodError extends AppError {
  constructor(message: string) {
    super('INVALID_ON_CALL_PERIOD', message)
  }
}

export class OnCallPeriodNotFoundError extends AppError {
  constructor(id: number) {
    super('ON_CALL_PERIOD_MISSING', `On-call period not found: ${id}`)
  }
}

export class OnCallPeriodOverlapError extends AppError {
  constructor() {
    super('ON_CALL_PERIOD_OVERLAP', 'The requested period overlaps with an existing on-call period.')
  }
}

export class InvalidPaginationError extends AppError {
  constructor(message: string) {
    super('INVALID_PAGINATION', message)
  }
}

export class InvalidIncidentError extends AppError {
  constructor(message: string) {
    super('INVALID_INCIDENT', message)
  }
}

export class IncidentNotFoundError extends AppError {
  constructor(id: number) {
    super('INCIDENT_MISSING', `Incident not found: ${id}`)
  }
}

export class IncidentOverlapError extends AppError {
  constructor() {
    super('INCIDENT_OVERLAP', 'Incident overlaps with an existing incident in the same on-call period')
  }
}

export class IncidentDuringWorkingHoursError extends AppError {
  constructor() {
    super('INCIDENT_DURING_WORKING_HOURS', 'All hours fall within working hours')
  }
}

export class HolidayAlreadyRegisteredError extends AppError {
  constructor(details?: readonly FieldIssue[]) {
    super('HOLIDAY_ALREADY_REGISTERED', 'Holiday already registered for this date', { details })
  }
}

/**
 * The one exception #492 adds to the Java set. The Java API stored a holiday dated outside its
 * period and nothing ever read it, so the row was inert; the desktop app refuses it where the screen
 * can point at the row. No Java class, and no Java message, to mirror.
 */
export class HolidayDateOutOfPeriodError extends AppError {
  constructor(message: string, details?: readonly FieldIssue[]) {
    super('HOLIDAY_DATE_OUT_OF_PERIOD', message, { details })
  }
}

export class HolidayNotFoundError extends AppError {
  constructor(message: string) {
    super('HOLIDAY_MISSING', message)
  }
}

export class InvalidCompensationRateError extends AppError {
  constructor(message: string, field?: string) {
    super('INVALID_COMPENSATION_RATE', message, fieldDetails(field, message))
  }
}

export class DuplicateCompensationRateError extends AppError {
  constructor(message: string) {
    super('DUPLICATE_COMPENSATION_RATE', message)
  }
}

export class CompensationRateNotFoundError extends AppError {
  constructor(message: string) {
    super('COMPENSATION_RATE_MISSING', message)
  }
}

export class ProtectedCompensationRateError extends AppError {
  readonly compensationRateId: number

  constructor(compensationRateId: number) {
    super(
      'PROTECTED_COMPENSATION_RATE',
      `Compensation rate ${compensationRateId} is protected and cannot be deleted; only OVERTIME_ALLOWANCE rates may be deleted`
    )
    this.compensationRateId = compensationRateId
  }
}

export class CalendarFeedNotConfiguredError extends AppError {
  constructor() {
    super(
      'CALENDAR_FEED_NOT_CONFIGURED',
      'No calendar feed URL is configured in the engineer profile'
    )
  }
}

export class InvalidCalendarFeedUrlError extends AppError {
  constructor(message: string, field?: string) {
    super('INVALID_CALENDAR_FEED_URL', message, fieldDetails(field, message))
  }
}

export class CalendarFeedAuthenticationError extends AppError {
  constructor(
    message = 'The calendar feed URL was rejected by the upstream server. Please check the URL in your profile.'
  ) {
    super('CALENDAR_FEED_AUTHENTICATION', message)
  }
}

export class CalendarFeedFetchError extends AppError {
  constructor(message: string, cause?: unknown) {
    super('CALENDAR_FEED_FETCH', message, { cause })
  }
}

export class CalendarFeedParseError extends AppError {
  constructor(message: string, cause?: unknown) {
    super('CALENDAR_FEED_PARSE', message, { cause })
  }
}

/**
 * The legacy export document is refused: not JSON, not this envelope, or its tables do not fit
 * together. Nothing is written, so the message says what to do — export it again, unedited — and
 * `details` points at the rows that did not hold.
 */
export class InvalidLegacyExportError extends AppError {
  constructor(message: string, details?: readonly FieldIssue[], cause?: unknown) {
    super('IMPORT_INVALID_DOCUMENT', message, { details, cause })
  }
}

/**
 * `formatVersion` is not the one this build reads. The envelope is versioned so a file from a newer
 * app is refused by name rather than half-read: the fix is a newer app, or a fresh export.
 */
export class UnknownLegacyExportFormatVersionError extends AppError {
  constructor(version: unknown) {
    super(
      'IMPORT_UNKNOWN_FORMAT_VERSION',
      `This file was written with export format version ${String(version)}, and this app reads version 1. Update the app; if it is current, export the file again from java-1.0.0.`
    )
  }
}

/**
 * The store holds more than the migrations' seed. The import preserves ids, so it cannot merge two
 * histories; replacing what is there would destroy data the user did not offer to remove.
 */
export class LegacyImportStoreNotEmptyError extends AppError {
  constructor() {
    super(
      'IMPORT_STORE_NOT_EMPTY',
      'This app already contains data, and the import only writes into an empty store: it preserves ids, so two histories cannot be merged. Import into a fresh install instead.'
    )
  }
}

/**
 * The one addition the port makes to a Java validation failure: the input a form has to point at.
 * The Java problem detail carried only `detail`, so it could not say which field it meant; the
 * message stays Java's, which is what a golden fixture compares. A failure that is not about one
 * field passes none, and the envelope omits `details`; one about several rows (a holiday set) builds
 * its own list, as `domain/holiday.ts` does.
 */
function fieldDetails(
  field: string | undefined,
  message: string
): { readonly details?: readonly FieldIssue[] } {
  return field === undefined ? {} : { details: [{ field, message }] }
}
