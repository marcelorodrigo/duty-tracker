import { execFileSync } from 'node:child_process'

function git(args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return null
  }
}

let base = git(['merge-base', 'HEAD', 'origin/master'])

if (base === null && process.env.GITHUB_BASE_REF) {
  git(['fetch', '--depth=2', 'origin', process.env.GITHUB_BASE_REF])
  base = git(['merge-base', 'HEAD', 'FETCH_HEAD'])
}

const diff =
  base !== null && base.trim() !== ''
    ? git(['diff', '--unified=0', base.trim()])
    : git(['diff', '--unified=0', 'HEAD'])

if (diff === null || diff === '') {
  process.exit(0)
}

const offenders = []
let file = null
let line = 0

for (const raw of diff.split('\n')) {
  if (raw.startsWith('+++ b/')) {
    file = raw.slice(6)

    continue
  }

  const hunk = raw.match(/^@@ -\d+(?:,\d+)? \+(\d+)/)

  if (hunk !== null) {
    line = Number(hunk[1])

    continue
  }

  if (raw.startsWith('+') && !raw.startsWith('+++') && file !== null) {
    if (!/\.(ts|vue|mts|mjs|js|css)$/.test(file)) {
      line += 1

      continue
    }

    const trimmed = raw.slice(1).trimStart()

    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('/*') ||
      trimmed.startsWith('{/*') ||
      trimmed === '*' ||
      trimmed.startsWith('* ')
    ) {
      offenders.push(`${file}:${line}: ${trimmed.slice(0, 80)}`)
    }

    line += 1
  }
}

if (offenders.length > 0) {
  console.error(`Added comment lines are not allowed (${offenders.length}):`)
  for (const offender of offenders) {
    console.error(`  ${offender}`)
  }
  process.exit(1)
}
