import type { UpdateSource } from '../updater/check'

/**
 * The network half of the updater (#507): the manifest and the archive come from GitHub Releases.
 *
 * A redirect is followed here, unlike the calendar-feed gateway: `releases/latest/download/...` is a
 * redirect by design, and release assets are served from a signed objects host. The URL rule that
 * matters — HTTPS — is checked before the request leaves the machine.
 */
export const MANIFEST_URL =
  'https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/latest.json'

export const MANIFEST_TIMEOUT_MS = 15_000
export const DOWNLOAD_TIMEOUT_MS = 5 * 60_000

/** Half a gigabyte is already far beyond an Electron bundle; the cap is a guard, not a budget. */
export const MAX_ARCHIVE_BYTES = 512 * 1024 * 1024

export type FetchImplementation = (
  url: string,
  init: { readonly signal: AbortSignal; readonly redirect: 'follow' }
) => Promise<Response>

export function createGitHubUpdateSource(
  fetchImplementation: FetchImplementation = (url, init) => fetch(url, init),
  limits: { readonly maxArchiveBytes?: number } = {}
): UpdateSource {
  const maxArchiveBytes = limits.maxArchiveBytes ?? MAX_ARCHIVE_BYTES

  return {
    async fetchManifest(url: string): Promise<unknown> {
      requireHttps(url)

      const response = await fetchImplementation(url, {
        signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS),
        redirect: 'follow'
      })

      if (!response.ok) {
        throw new Error(`the update manifest answered ${String(response.status)}`)
      }

      return response.json()
    },

    async download(url: string, expectedSize: number): Promise<Uint8Array> {
      requireHttps(url)

      const response = await fetchImplementation(url, {
        signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
        redirect: 'follow'
      })

      if (!response.ok) {
        throw new Error(`the update archive answered ${String(response.status)}`)
      }

      const declaredHeader = response.headers.get('content-length')
      const declared = declaredHeader === null ? Number.NaN : Number(declaredHeader)

      if (Number.isFinite(declared) && declared > maxArchiveBytes) {
        throw new Error('the update archive is larger than this updater will download')
      }

      // The signed manifest names the size; a body that announces another one is the wrong archive
      // (or an attack) and is refused before it is read.
      if (Number.isFinite(declared) && declared !== expectedSize) {
        throw new Error(
          `the update archive announced ${String(declared)} bytes, expected ${String(expectedSize)}`
        )
      }

      const reader = response.body?.getReader()

      if (reader === undefined) {
        throw new Error('the update archive had no body')
      }

      const chunks: Uint8Array[] = []
      let total = 0

      for (;;) {
        const { done, value } = await reader.read()

        if (done) {
          break
        }

        total += value.byteLength

        // Checked as it arrives too: a chunked response declares no length, so the signed size is
        // the budget rather than a number read after the whole body is in hand.
        if (total > maxArchiveBytes) {
          await reader.cancel()

          throw new Error('the update archive is larger than this updater will download')
        }

        if (total > expectedSize) {
          await reader.cancel()

          throw new Error(
            `the update archive is longer than the ${String(expectedSize)} bytes its manifest declares`
          )
        }

        chunks.push(value)
      }

      const archive = new Uint8Array(total)
      let offset = 0

      for (const chunk of chunks) {
        archive.set(chunk, offset)
        offset += chunk.byteLength
      }

      return archive
    }
  }
}

function requireHttps(url: string): void {
  if (!url.startsWith('https://')) {
    throw new Error('the updater only speaks HTTPS')
  }
}
