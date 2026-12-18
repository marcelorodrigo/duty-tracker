#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Keeps the Wails build assets in step with app/package.json, the single version source (#739).
 *
 *   node scripts/wails-sync-version.mjs  # rewrite config.yml and both Info.plist files
 *
 * Run by the `sync:version` task before every build; `wails3 package` copies the
 * Info.plist files after syncing, so no drift check is needed in CI.
 */
const appRoot = fileURLToPath(new URL('..', import.meta.url))
const version = JSON.parse(readFileSync(join(appRoot, 'package.json'), 'utf8')).version

function sync(path, update) {
  const absolute = join(appRoot, path)
  const before = readFileSync(absolute, 'utf8')
  const after = update(before)

  if (after === before) {
    return
  }

  writeFileSync(absolute, after)
  console.log(`updated ${path}`)
}

function updatePlist(contents) {
  return contents
    .replace(
      /(<key>CFBundleVersion<\/key>\s*<string>)[^<]*(<\/string>)/,
      `$1${version}$2`
    )
    .replace(
      /(<key>CFBundleShortVersionString<\/key>\s*<string>)[^<]*(<\/string>)/,
      `$1${version}$2`
    )
}

sync('build/config.yml', (contents) =>
  contents.replace(/^ {2}version: "[^"]*"$/m, `  version: "${version}"`)
)
sync('build/darwin/Info.plist', updatePlist)
sync('build/darwin/Info.dev.plist', updatePlist)
