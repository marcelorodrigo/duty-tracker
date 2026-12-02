/**
 * The envelope every operation answers with. Electron's IPC transport copies an error's message
 * and little else, so a thrown error cannot carry a code across the boundary: the code travels in
 * the result instead, and nothing thrown ever crosses it.
 */

/** The complete set of failures an operation may report. A code that is not here cannot be sent. */
export type ErrorCode = 'VALIDATION_FAILED' | 'PROFILE_MISSING' | 'INTERNAL'

/** One field-level complaint, so a form can point at the input that failed. */
export interface FieldIssue {
  /** Dotted path of the offending value; `''` when the payload as a whole was rejected. */
  readonly field: string
  readonly message: string
}

/**
 * What a failed operation reports. `details` is set when the failure has field-level detail, which
 * `VALIDATION_FAILED` always does and nothing else does today.
 */
export interface FailureError {
  readonly code: ErrorCode
  readonly message: string
  readonly details?: readonly FieldIssue[]
}

export interface Success<Data> {
  readonly ok: true
  readonly data: Data
}

export interface Failure {
  readonly ok: false
  readonly error: FailureError
}

export type Result<Data> = Success<Data> | Failure

export function success<Data>(data: Data): Success<Data> {
  return { ok: true, data }
}

export function failure(code: ErrorCode, message: string, details?: readonly FieldIssue[]): Failure {
  return {
    ok: false,
    error: details === undefined ? { code, message } : { code, message, details }
  }
}

/**
 * A failure the app means to report. Anything else that reaches the boundary is a bug and becomes
 * `INTERNAL`, so a use case says what it means rather than leaking whatever it caught.
 */
export class AppError extends Error {
  readonly code: ErrorCode

  readonly details: readonly FieldIssue[] | undefined

  constructor(
    code: ErrorCode,
    message: string,
    options: { readonly details?: readonly FieldIssue[]; readonly cause?: unknown } = {}
  ) {
    super(message, { cause: options.cause })
    this.name = 'AppError'
    this.code = code
    this.details = options.details
  }
}
