/**
 * `--name value` pairs for a release script. Both `updater-keygen.mjs` and `sign-manifest.mjs` take
 * only options of that shape, so the parsing lives once.
 */
export function parseArguments(argv) {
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
