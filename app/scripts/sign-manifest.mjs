#!/usr/bin/env node
import { createHash, createPrivateKey, sign } from 'node:crypto'
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Writes `latest.json`, the signed manifest the app's updater reads (#507).
 *
 *   DUTY_TRACKER_SIGNING_KEY="$(cat /secure/updater-key.pem)" \
 *     node scripts/sign-manifest.mjs \
 *       --archive dist/DutyTracker-1.0.0.zip \
 *       --version 1.0.0 \
 *       --url https://github.com/marcelorodrigo/duty-tracker/releases/download/v1.0.0/DutyTracker-1.0.0.zip \
 *       --out latest.json
 *
 * `--key path/to/key.pem` reads the key from a file instead, for a local rehearsal. In CI the key is
 * the `DUTY_TRACKER_SIGNING_KEY` secret and never touches the checkout.
 *
 * The signature covers `JSON.stringify([version, url, size, sha256])`, byte for byte the payload
 * `src/main/updater/manifest.ts` verifies. Changing either side means changing both: the app test
 * `test/main/updater/release-script.test.ts` runs this script and verifies its output with the
 * app's own verifier, so drift fails the build.
 */
const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const options = parseArguments(process.argv.slice(2))

for (const required of ['archive', 'version', 'url']) {
  if (options[required] === undefined) {
    throw new Error(`--${required} is required`)
  }
}

if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(options.version)) {
  throw new Error(`--version must be MAJOR.MINOR.PATCH, got ${options.version}`)
}

if (!options.url.startsWith('https://')) {
  throw new Error('--url must be an HTTPS URL')
}

const archivePath = resolve(appRoot, options.archive)
const size = statSync(archivePath).size
const sha256 = await sha256File(archivePath)
const privateKey = readPrivateKey(options.key)
const payload = Buffer.from(JSON.stringify([options.version, options.url, size, sha256]), 'utf8')
const signature = sign(null, payload, privateKey).toString('base64')
const manifest = { version: options.version, url: options.url, size, sha256, signature }
const outputPath = resolve(appRoot, options.out ?? 'latest.json')

writeFileSync(outputPath, `${JSON.stringify(manifest, null, 2)}\n`)

console.log(`wrote ${outputPath}`)
console.log(`  version ${options.version}`)
console.log(`  size    ${size}`)
console.log(`  sha256  ${sha256}`)

async function sha256File(path) {
  const hash = createHash('sha256')

  await new Promise((resolvePromise, reject) => {
    const stream = createReadStream(path)

    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('error', reject)
    stream.on('end', resolvePromise)
  })

  return hash.digest('hex')
}

function readPrivateKey(explicitPath) {
  if (explicitPath !== undefined) {
    return createPrivateKey(readFileSync(resolve(appRoot, explicitPath), 'utf8'))
  }

  const fromEnvironment = process.env.DUTY_TRACKER_SIGNING_KEY

  if (fromEnvironment === undefined || fromEnvironment === '') {
    throw new Error(
      'no signing key: set DUTY_TRACKER_SIGNING_KEY (PEM or base64 PKCS#8) or pass --key <path>'
    )
  }

  return fromEnvironment.includes('-----BEGIN')
    ? createPrivateKey(fromEnvironment)
    : createPrivateKey({ key: Buffer.from(fromEnvironment, 'base64'), format: 'der', type: 'pkcs8' })
}

function parseArguments(argv) {
  const parsed = {}

  for (let index = 0; index < argv.length; index += 2) {
    const name = argv[index]
    const value = argv[index + 1]

    if (!name?.startsWith('--') || value === undefined) {
      throw new Error(`unexpected argument: ${String(name)}`)
    }

    parsed[name.slice(2)] = value
  }

  return parsed
}
