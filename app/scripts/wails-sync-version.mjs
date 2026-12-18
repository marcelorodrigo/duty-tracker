#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Keeps the Wails build assets in step with app/frontend/package.json, the single version source
 * (#739).
 *
 *   node scripts/wails-sync-version.mjs          # rewrite config.yml and both Info.plist files
 *   node scripts/wails-sync-version.mjs --check  # fail if any of them is out of date
 */
const appRoot = fileURLToPath(new URL('..', import.meta.url))
const check = process.argv.includes('--check')
const version = JSON.parse(readFileSync(join(appRoot, 'frontend', 'package.json'), 'utf8')).version
let stale = false

function sync(path, update) {
  const absolute = join(appRoot, path)
  const before = readFileSync(absolute, 'utf8')
  const after = update(before)

  if (after === before) {
    return
  }

  stale = true
  if (!check) {
    writeFileSync(absolute, after)
  }
  console.log(`${check ? 'stale' : 'updated'} ${path}`)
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

if (check && stale) {
  console.error(`Wails build assets are out of date; run node scripts/wails-sync-version.mjs`)
  process.exitCode = 1
}
