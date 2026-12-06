// The prover for the port's `BigDecimal` path (#488): Java's `BigDecimal.valueOf(double)` rounds the
// shortest decimal that round-trips, and this is how the TypeScript port claims to reproduce it.
//
// Java computes the standby-hours formulas as `double`s and only then becomes a decimal; the port
// does the same (`fromJavaDouble`), so the two must agree at scale 4 for every value the formulas can
// produce. The sweep below covers all of them — every handover hour and minute, on a working and a
// non-working day, plus every same-day elapsed time — rather than the handful the golden fixtures
// carry (none of which is inexactly representable in binary).
//
// Run with `pnpm parity` from `app/`. A machine without a JDK reports that it skipped instead of
// failing, the way the Java build's Dockerless tests did: the probe is a claim about Java, so
// without Java there is nothing to prove. The probe carries its own copy of the expression, which is
// why it outlived the tree that expression came from (#512).

import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import Decimal from 'decimal.js'

const SCALE = 4
const probe = fileURLToPath(new URL('./parity/RoundingProbe.java', import.meta.url))

const java = spawnSync('java', [probe], { encoding: 'utf8' })

if (java.error?.code === 'ENOENT') {
  console.log('parity: skipped - no `java` on PATH, so the JDK side cannot be checked')
  process.exit(0)
}

if (java.status !== 0) {
  console.error(java.stderr || `parity: the Java probe exited with status ${java.status}`)
  process.exit(1)
}

const rows = java.stdout.trimEnd().split('\n')
const mismatches = []

for (const row of rows) {
  const [raw, expected] = row.split('|')
  // `src/main/domain/money.ts`: `new Decimal(String(raw)).toDecimalPlaces(4, HALF_UP).toFixed(4)`.
  const port = new Decimal(String(Number(raw)))
    .toDecimalPlaces(SCALE, Decimal.ROUND_HALF_UP)
    .toFixed(SCALE)

  if (port !== expected) {
    mismatches.push({ raw, java: expected, port })
  }
}

if (mismatches.length > 0) {
  console.error(`parity: ${mismatches.length} of ${rows.length} values disagree with the JDK`)

  for (const mismatch of mismatches.slice(0, 10)) {
    console.error(`  raw ${mismatch.raw}: java ${mismatch.java}, port ${mismatch.port}`)
  }

  process.exit(1)
}

console.log(`parity: ${rows.length} standby-path values agree with the JDK at scale ${SCALE}`)
