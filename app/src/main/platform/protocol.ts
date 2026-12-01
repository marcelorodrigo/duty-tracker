import { net, protocol } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { APP_SCHEME, appPathFor, contentSecurityPolicy, devServerRequestUrl } from './protocol-rules'

const rendererRoot = join(__dirname, '../renderer')
const devServerUrl = process.env.ELECTRON_RENDERER_URL

/** Must run before `app.whenReady()`: a scheme's privileges cannot change once Electron is ready. */
export function registerAppScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APP_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true
      }
    }
  ])
}

/**
 * Serves the renderer over `app://` instead of `file://`, in development and in production alike:
 * `file://` has an opaque origin, so it cannot be a CSP `'self'` and every request looks foreign.
 */
export function registerAppProtocol(): void {
  const policy = contentSecurityPolicy(devServerUrl)

  protocol.handle(APP_SCHEME, async (request) => {
    const { pathname, search } = new URL(request.url)

    if (devServerUrl) {
      return withPolicy(
        await net.fetch(devServerRequestUrl(devServerUrl, pathname, search)),
        policy
      )
    }

    const file = appPathFor(rendererRoot, pathname)

    if (file === null) {
      return new Response('Not found', {
        status: 404,
        headers: { 'content-security-policy': policy }
      })
    }

    return withPolicy(await net.fetch(pathToFileURL(file).href), policy)
  })
}

async function withPolicy(response: Response, policy: string): Promise<Response> {
  const headers = new Headers(response.headers)
  headers.set('content-security-policy', policy)

  return new Response(response.body, { status: response.status, headers })
}
