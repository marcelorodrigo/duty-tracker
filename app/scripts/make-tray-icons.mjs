#!/usr/bin/env node
/**
 * Draws the menu-bar template icon (#506): `dutyTemplate.png` at 16×16 and its `@2x` at 32×32.
 *
 * A template image is pure alpha — macOS paints it black on a light menu bar and white on a dark
 * one, which is why there is one asset rather than a light and a dark pair. The glyph is rasterised
 * here, with four samples per pixel for the edges, so the icons are a reviewable source file instead
 * of opaque binaries: run `pnpm icons:tray` and the two PNGs are rewritten byte for byte.
 */
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources', 'tray')
const SAMPLES = 4

/** The 16-point grid the glyph is drawn on; the @2x icon is the same grid at twice the pixels. */
const DESIGN = 16
const CENTER = DESIGN / 2
const RADIUS = 6.4
const STROKE = 1.5
const HANDS = [
  // Twelve o'clock, then four o'clock: a clock face that reads at 16px.
  { x1: CENTER, y1: CENTER, x2: CENTER, y2: 4.6, width: 1.5 },
  { x1: CENTER, y1: CENTER, x2: 10.6, y2: 9.2, width: 1.2 }
]

/** Coverage in [0, 1] at a point: inside the ring or a hand. */
function coverage(x, y) {
  const distance = Math.hypot(x - CENTER, y - CENTER)

  if (Math.abs(distance - RADIUS) <= STROKE / 2) {
    return true
  }

  return HANDS.some((hand) => distanceToSegment(x, y, hand) <= hand.width / 2)
}

function distanceToSegment(x, y, { x1, y1, x2, y2 }) {
  const dx = x2 - x1
  const dy = y2 - y1
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / length))

  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy))
}

/** One RGBA PNG, black pixels with supersampled alpha, as a template image expects. */
function templatePng(size) {
  const pixels = Buffer.alloc(size * size * 4)

  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      let covered = 0

      for (let sampleY = 0; sampleY < SAMPLES; sampleY += 1) {
        for (let sampleX = 0; sampleX < SAMPLES; sampleX += 1) {
          const x = ((column + (sampleX + 0.5) / SAMPLES) * DESIGN) / size
          const y = ((row + (sampleY + 0.5) / SAMPLES) * DESIGN) / size

          if (coverage(x, y)) {
            covered += 1
          }
        }
      }

      const offset = (row * size + column) * 4
      pixels[offset] = 0
      pixels[offset + 1] = 0
      pixels[offset + 2] = 0
      pixels[offset + 3] = Math.round((covered / (SAMPLES * SAMPLES)) * 255)
    }
  }

  return encodePng(size, size, pixels)
}

function encodePng(width, height, pixels) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bit depth
  header[9] = 6 // colour type: RGBA
  // Compression, filter and interlace are the only legal values: 0, 0, 0.

  // Every scan line is prefixed with filter type 0 (None); the data is small enough that the
  // compressed size is not worth a smarter filter.
  const raw = Buffer.alloc((width * 4 + 1) * height)

  for (let row = 0; row < height; row += 1) {
    pixels.copy(raw, row * (width * 4 + 1) + 1, row * width * 4, (row + 1) * width * 4)
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)

  const body = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body), 0)

  return Buffer.concat([length, body, crc])
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index

  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
  }

  return value >>> 0
})

function crc32(buffer) {
  let crc = 0xffffffff

  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  }

  return (crc ^ 0xffffffff) >>> 0
}

mkdirSync(OUT, { recursive: true })
writeFileSync(join(OUT, 'dutyTemplate.png'), templatePng(16))
writeFileSync(join(OUT, 'dutyTemplate@2x.png'), templatePng(32))
console.log(`wrote ${join(OUT, 'dutyTemplate.png')} and dutyTemplate@2x.png`)
