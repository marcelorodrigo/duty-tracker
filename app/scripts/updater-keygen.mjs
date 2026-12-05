#!/usr/bin/env node
import { generateKeyPairSync } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Creates the ed25519 pair the updater's trust anchor comes from (#507).
 *
 * The public half is written into the source tree, because it ships compiled into the binary. The
 * private half is never part of the repository: it goes to `.secrets/` (git-ignored) or wherever
 * `--private` points, and lives on as the `DUTY_TRACKER_SIGNING_KEY` release secret. Losing it means
 * the next release has to ship a new trust anchor — the old one will not vouch for it.
 *
 *   node scripts/updater-keygen.mjs
 */
const appRoot = resolve(fileURLToPath(new URL('..', import.meta.url)))
const args = parseArguments(process.argv.slice(2))
const privatePath = resolve(appRoot, args.private ?? '.secrets/updater-signing-key.pem')
const publicPath = resolve(appRoot, args.public ?? 'src/main/updater/public-key.ts')

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const publicBase64 = publicKey.export({ format: 'der', type: 'spki' }).toString('base64')
const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' })

mkdirSync(dirname(privatePath), { recursive: true })
writeFileSync(privatePath, privatePem, { mode: 0o600 })
writeFileSync(
  publicPath,
  `/**
 * The ed25519 key the app trusts (#507), as base64 SPKI DER. It is compiled into the binary rather
 * than read from disk: a key beside the bundle could be swapped with the bundle it is meant to
 * vouch for.
 *
 * The matching private key is not in this repository. \`scripts/updater-keygen.mjs\` writes a fresh
 * pair (public half here, private half outside the tree) and \`scripts/sign-manifest.mjs\` reads it
 * from \`DUTY_TRACKER_SIGNING_KEY\` when a release is published.
 */
export const UPDATE_PUBLIC_KEY = '${publicBase64}'
`
)

console.log(`private key: ${privatePath} (keep it out of the repository)`)
console.log(`public key:  ${publicPath}`)
console.log(`public key:  ${publicBase64}`)
console.log('')
console.log('Add the private key as the DUTY_TRACKER_SIGNING_KEY repository secret before releasing.')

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
