import { SCAN_SOUND_RATE, SCAN_STEP_MS, type WalkScanMetrics } from "./walk-scan"

/**
 * The walk scan's music measure (Features/08 Part 5, `workspace/docs/review-list.md`):
 * how much of each half second's sound is held notes, 0 to 100. Free: worked
 * out on Content's own server from the sound the scan already reads, with no
 * AI and no bill.
 *
 * How it hears music: the sound is cut into slices of 64 milliseconds, each
 * slice's pitches are found, and a pitch that stands well clear of the noise
 * and is still there in the next slice counts as held. Music holds its notes,
 * and holds several at once. A street's noise holds none. Speech holds a
 * pitch for a syllable and then breaks, so it scores in between, and a
 * stretch of it rarely stays high for long. The finder then asks for the
 * measure to stay high for seconds on end (walk-finders.ts).
 *
 * Not yet measured on Tyler's own footage: no walk was on this Mac when it
 * was built (9 Dec 2026). The doc says so until it is.
 */

const SIZE = 512
const HOP = 256
/** The pitches listened to: about 150 to 3,000 cycles a second, where tunes and voices sit; traffic's rumble sits lower. */
const LOW_BIN = 10
const HIGH_BIN = 192
/** How far above the slice's usual level a pitch must stand to count. */
const PEAK_OVER_USUAL = 6
/** Slices quieter than this, in decibels below full, are silence and hold nothing. */
const QUIET_DB = -55

const window = Float64Array.from({ length: SIZE }, (_, index) => 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (SIZE - 1)))
const reversed = Uint16Array.from({ length: SIZE }, (_, index) => {
  let result = 0
  for (let bit = 0, value = index; bit < Math.log2(SIZE); bit++, value >>= 1) result = (result << 1) | (value & 1)
  return result
})

/** The strength of each pitch in one slice (a plain radix-2 FFT). */
function spectrum(samples: Float64Array): Float64Array {
  const re = new Float64Array(SIZE)
  const im = new Float64Array(SIZE)
  for (let index = 0; index < SIZE; index++) re[reversed[index]] = samples[index] * window[index]
  for (let size = 2; size <= SIZE; size <<= 1) {
    const half = size >> 1
    const step = (-2 * Math.PI) / size
    for (let start = 0; start < SIZE; start += size) {
      for (let k = 0; k < half; k++) {
        const angle = step * k
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        const a = start + k
        const b = a + half
        const tr = re[b] * cos - im[b] * sin
        const ti = re[b] * sin + im[b] * cos
        re[b] = re[a] - tr
        im[b] = im[a] - ti
        re[a] += tr
        im[a] += ti
      }
    }
  }
  const strength = new Float64Array(HIGH_BIN - LOW_BIN + 1)
  for (let bin = LOW_BIN; bin <= HIGH_BIN; bin++) strength[bin - LOW_BIN] = Math.hypot(re[bin], im[bin])
  return strength
}

/** The pitches standing well clear of the slice's usual level, by position. */
function peaksOf(strength: Float64Array): number[] {
  const sorted = Float64Array.from(strength).sort()
  const usual = sorted[sorted.length >> 1] || 1e-9
  const peaks: number[] = []
  for (let index = 1; index < strength.length - 1; index++) {
    const value = strength[index]
    if (value > strength[index - 1] && value >= strength[index + 1] && value > usual * PEAK_OVER_USUAL) peaks.push(index)
  }
  return peaks
}

/** Reads the sound as it arrives (16-bit, one channel), one music measure each half second. */
export function createToneMeter(rate = SCAN_SOUND_RATE) {
  const samplesPerStep = (rate * SCAN_STEP_MS) / 1000
  const buffer = new Float64Array(SIZE)
  let filled = 0
  let pending = new Uint8Array(0)
  let previous: number[] = []
  let held = 0
  let slices = 0
  /** How many slices were read before this one, which is when it is heard. */
  let read = 0
  const tone: number[] = []

  function slice() {
    // A slice counts in the half second its middle falls in. A half second is no whole number of slices, so
    // counting slices instead ran 2.4% behind the file, over a minute by the end of an hour (19 Dec 2026).
    if ((read * HOP + SIZE / 2) / samplesPerStep >= tone.length + 1) close()
    read++
    let squares = 0
    for (let index = 0; index < SIZE; index++) squares += buffer[index] * buffer[index]
    const loud = 20 * Math.log10(Math.max(Math.sqrt(squares / SIZE), 1e-5))
    const peaks = loud < QUIET_DB ? [] : peaksOf(spectrum(buffer))
    if (peaks.length) {
      const before = new Set(previous)
      const kept = peaks.filter((peak) => before.has(peak - 1) || before.has(peak) || before.has(peak + 1)).length
      // One held pitch is a hum or a whistle; music holds several, so fewer than three counts for less.
      held += (kept / peaks.length) * Math.min(1, kept / 3)
    }
    previous = peaks
    slices++
  }

  function close() {
    if (!slices) return
    tone.push(Math.round((100 * held) / slices))
    held = 0
    slices = 0
  }

  return {
    push(chunk: Uint8Array) {
      const joined = new Uint8Array(pending.length + chunk.length)
      joined.set(pending)
      joined.set(chunk, pending.length)
      const view = new DataView(joined.buffer, joined.byteOffset, joined.byteLength)
      let at = 0
      for (; at + 1 < joined.length; at += 2) {
        buffer[filled++] = view.getInt16(at, true) / 32768
        if (filled === SIZE) {
          slice()
          buffer.copyWithin(0, HOP)
          filled = SIZE - HOP
        }
      }
      pending = joined.slice(at)
    },
    finish() {
      close()
      return tone
    },
  }
}

/** How long one number of a scan made before 19 Dec 2026 lasts: 16 slices, not the half second it was kept as. */
const OLD_STEP_MS = (16 * HOP * 1000) / SCAN_SOUND_RATE

/**
 * A saved scan with its music numbers at the right moments of the file. Scans
 * made before 19 Dec 2026 have fewer of them than of the loudness, each a
 * little too long, so they are laid out again by when they were heard, and
 * nothing needs scanning twice.
 */
export function withToneInStep(scan: WalkScanMetrics): WalkScanMetrics {
  const { tone, loud, stepMs } = scan
  if (!tone?.length || loud.length - tone.length <= 1) return scan
  return { ...scan, tone: loud.map((_, step) => tone[Math.min(tone.length - 1, Math.floor(((step + 0.5) * stepMs) / OLD_STEP_MS))]) }
}
