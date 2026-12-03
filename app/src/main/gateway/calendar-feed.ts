import { validateCalendarFeedUrl } from '../domain/calendar-feed-url'
import {
  CalendarFeedAuthenticationError,
  CalendarFeedFetchError
} from '../domain/errors'
import { AppError } from '../../contract/result'

/**
 * `HttpCalendarFeedGateway`, ported: the app fetches the feed itself, in the main process, because a
 * desktop app has no browser CORS rule to work around (#473, #497).
 *
 * The Java gateway's limits are kept, and so is its order of checks:
 *
 * - the URL rule runs first, so an invalid URL never leaves the machine (`CalendarFeedUrlValidator`
 *   was called again here, after the use case had already validated it);
 * - a redirect is refused outright, which is also why this never follows one to a private address;
 * - `401`, `403` and `404` are the authentication failure, every other `4xx`/`5xx` is a fetch failure;
 * - the body is capped at 1 MB, checked from `Content-Length` when the response declares it and again
 *   as it is read, so a chunked response cannot grow past the cap either;
 * - the request has 5 seconds to answer and the body 10, the two numbers `JdkClientHttpRequestFactory`
 *   took.
 *
 * What is not Java's: `fetch` is a web API, so those numbers become deadlines around a promise rather
 * than socket timeouts. The 5 seconds cover connect, TLS and headers — everything before the status
 * line — where Java timed the TCP connect alone, and the 10 cover the whole body where Java timed
 * each socket read. A slow but steady body can therefore fail here and pass there. Every one of them
 * answers the same fetch failure, because that is what a caller can act on.
 */

/** `HttpCalendarFeedGateway.MAX_BODY_SIZE_BYTES`. */
export const MAX_BODY_BYTES = 1024 * 1024

/** `HttpCalendarFeedGateway.CONNECT_TIMEOUT`. */
export const CONNECT_TIMEOUT_MS = 5_000

/** `HttpCalendarFeedGateway.READ_TIMEOUT`. */
export const READ_TIMEOUT_MS = 10_000

/** The one thing a use case needs from the network; a test hands over a fake instead. */
export interface CalendarFeedGateway {
  fetch(url: string): Promise<string>
}

/**
 * The HTTP call itself, injectable so no test opens a socket. `redirect: 'manual'` is part of the
 * contract rather than a caller's choice: the gateway has to see a `3xx` to refuse it.
 */
export type FetchImplementation = (
  url: string,
  init: { readonly signal: AbortSignal; readonly redirect: 'manual' }
) => Promise<Response>

export function createHttpCalendarFeedGateway(
  fetchImplementation: FetchImplementation = (url, init) => fetch(url, init)
): CalendarFeedGateway {
  return {
    async fetch(url: string): Promise<string> {
      validateCalendarFeedUrl(url)

      const controller = new AbortController()
      let deadline = setTimeout(
        () => controller.abort(new Error('calendar feed connection timed out')),
        CONNECT_TIMEOUT_MS
      )

      try {
        const response = await deadlineFor(
          controller,
          fetchImplementation(url, { signal: controller.signal, redirect: 'manual' })
        )

        clearTimeout(deadline)
        refuseStatus(response)
        refuseOversizedContentLength(response)

        deadline = setTimeout(
          () => controller.abort(new Error('calendar feed read timed out')),
          READ_TIMEOUT_MS
        )

        return await deadlineFor(controller, readBody(response))
      } catch (error) {
        // A response we are not going to read — a redirect, a refusal status, a body already declared
        // too large — is otherwise left open until the socket's own timeout; aborting releases it.
        // A successful body has been fully read before this point, so it is untouched.
        controller.abort()

        // The URL rule and the status refusals are already this app's own errors; anything else is
        // the network, and Java answered that with the one fetch message.
        if (error instanceof AppError) {
          throw error
        }

        throw new CalendarFeedFetchError('Failed to fetch calendar feed', error)
      } finally {
        clearTimeout(deadline)
      }
    }
  }
}

/** `Ical4jCalendarFeedGateway`'s status mapping, in its order: redirects, then the auth failures. */
function refuseStatus(response: Response): void {
  if (response.status >= 300 && response.status < 400) {
    throw new CalendarFeedFetchError('Calendar feed redirects are not allowed')
  }

  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new CalendarFeedAuthenticationError()
  }

  if (response.status >= 400 && response.status < 600) {
    throw new CalendarFeedFetchError(
      `Calendar feed upstream returned HTTP ${response.status}`
    )
  }
}

function refuseOversizedContentLength(response: Response): void {
  const declared = response.headers.get('content-length')

  if (declared !== null && Number(declared) > MAX_BODY_BYTES) {
    throw new CalendarFeedFetchError('Calendar feed response body exceeds maximum size')
  }
}

/**
 * The body as UTF-8 text, never more than the cap: bytes are counted as they arrive, so a response
 * without a `Content-Length` cannot stream past it. Decoding replaces an invalid sequence the way
 * the Java gateway's `new String(bytes, UTF_8)` did.
 */
async function readBody(response: Response): Promise<string> {
  const reader = response.body?.getReader()

  if (reader === undefined || reader === null) {
    return ''
  }

  const chunks: Uint8Array[] = []
  let length = 0

  for (;;) {
    const { done, value } = await reader.read()

    if (done) {
      break
    }

    length += value.byteLength

    if (length > MAX_BODY_BYTES) {
      await reader.cancel()

      throw new CalendarFeedFetchError('Calendar feed response body exceeds maximum size')
    }

    chunks.push(value)
  }

  const body = new Uint8Array(length)
  let offset = 0

  for (const chunk of chunks) {
    body.set(chunk, offset)
    offset += chunk.byteLength
  }

  return new TextDecoder().decode(body)
}

/** Rejects with the abort reason when the deadline passes, whichever promise settles first. */
function deadlineFor<Result>(
  controller: AbortController,
  work: Promise<Result>
): Promise<Result> {
  return Promise.race([
    work,
    new Promise<never>((_resolve, reject) => {
      if (controller.signal.aborted) {
        reject(controller.signal.reason)

        return
      }

      controller.signal.addEventListener('abort', () => reject(controller.signal.reason), {
        once: true
      })
    })
  ])
}
