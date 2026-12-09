/**
 * The walk scan (`workspace/docs/review-list.md`): what the background worker
 * measures in a file once, so the Review list's finders can work from the
 * numbers whenever they are asked, with any settings, without reading the
 * file again. A free check of the picture and the sound, no AI (Tyler, 8 Dec
 * 2026: "Free picture check").
 *
 * The worker reads the smooth copy as small grey frames, SCAN_FPS a second at
 * SCAN_WIDTH by SCAN_HEIGHT, and the sound as one 8,000-a-second channel. Each
 * half second (SCAN_STEP_MS) gets one number per measure, kept as whole
 * numbers so a long walk's scan stays small.
 */

export const SCAN_STEP_MS = 500
export const SCAN_FPS = 4
export const SCAN_WIDTH = 96
export const SCAN_HEIGHT = 54
export const SCAN_SOUND_RATE = 8000
/** Tyler, 8 Dec 2026, of which files are scanned as they arrive: "Videos over 5 minutes". */
export const AUTO_SCAN_MIN_MS = 5 * 60_000
/** The furthest the picture is looked for having moved between two frames, in scan pixels. */
const SHIFT_REACH = 3

export type WalkScanMetrics = {
  stepMs: number
  /** How bright, 0 to 255. */
  bright: number[]
  /** How sharp: the picture's edges, times 10. */
  sharp: number[]
  /** How uneven the picture is: its spread of light, 0 to 255. A hand over the lens is even. */
  spread: number[]
  /** How much the picture changed from the frame before, times 10. */
  change: number[]
  /** How suddenly the camera's movement changed, in scan pixels times 10. Walking bounce is steady; shake is not. */
  jolt: number[]
  /** How loud, in decibels below full, -100 to 0. Empty when the file has no sound. */
  loud: number[]
  /**
   * How much of the sound is held notes, 0 to 100, for the Music finder
   * (music-tone.ts). Empty when the file has no sound. Absent on a scan made
   * before it existed, which the Music finder says to scan again.
   */
  tone?: number[]
}

/** One frame's own numbers, before they are joined into half seconds. */
type FrameNumbers = { bright: number; sharp: number; spread: number; change: number; jolt: number }

/**
 * Reads frames as they arrive, keeping only the one before, so a two-hour
 * walk never sits in memory whole.
 */
export function createFrameMeter(width = SCAN_WIDTH, height = SCAN_HEIGHT, fps = SCAN_FPS) {
  const frameBytes = width * height
  const framesPerStep = Math.max(1, Math.round((fps * SCAN_STEP_MS) / 1000))
  let pending = new Uint8Array(0)
  let previous: Uint8Array | null = null
  let previousShift: [number, number] | null = null
  let step: FrameNumbers[] = []
  const out = { bright: [] as number[], sharp: [] as number[], spread: [] as number[], change: [] as number[], jolt: [] as number[] }

  function closeStep() {
    if (!step.length) return
    const mean = (key: keyof FrameNumbers) => step.reduce((sum, frame) => sum + frame[key], 0) / step.length
    out.bright.push(Math.round(mean("bright")))
    out.sharp.push(Math.round(mean("sharp") * 10))
    out.spread.push(Math.round(mean("spread")))
    out.change.push(Math.round(mean("change") * 10))
    out.jolt.push(Math.round(mean("jolt") * 10))
    step = []
  }

  function frame(pixels: Uint8Array) {
    let sum = 0
    for (let i = 0; i < pixels.length; i++) sum += pixels[i]
    const bright = sum / pixels.length
    let spreadSum = 0
    for (let i = 0; i < pixels.length; i++) spreadSum += (pixels[i] - bright) ** 2
    let edges = 0
    let edgeCount = 0
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const at = y * width + x
        edges += Math.abs(4 * pixels[at] - pixels[at - 1] - pixels[at + 1] - pixels[at - width] - pixels[at + width])
        edgeCount++
      }
    }
    let change = 0
    let jolt = 0
    if (previous) {
      for (let i = 0; i < pixels.length; i++) change += Math.abs(pixels[i] - previous[i])
      change /= pixels.length
      const shift = bestShift(previous, pixels, width, height)
      if (previousShift) jolt = Math.hypot(shift[0] - previousShift[0], shift[1] - previousShift[1])
      previousShift = shift
    }
    previous = pixels
    step.push({ bright, sharp: edges / Math.max(1, edgeCount), spread: Math.sqrt(spreadSum / pixels.length), change, jolt })
    if (step.length >= framesPerStep) closeStep()
  }

  return {
    /** Takes the next bytes of the grey frames, in any size of piece. */
    push(chunk: Uint8Array) {
      const joined = new Uint8Array(pending.length + chunk.length)
      joined.set(pending)
      joined.set(chunk, pending.length)
      let at = 0
      while (joined.length - at >= frameBytes) {
        frame(joined.slice(at, at + frameBytes))
        at += frameBytes
      }
      pending = joined.slice(at)
    },
    finish() {
      closeStep()
      return out
    },
  }
}

/** How far the picture moved between two frames, the shift that matches them best, every second pixel compared. */
function bestShift(a: Uint8Array, b: Uint8Array, width: number, height: number): [number, number] {
  let best: [number, number] = [0, 0]
  let bestScore = Infinity
  for (let dy = -SHIFT_REACH; dy <= SHIFT_REACH; dy++) {
    for (let dx = -SHIFT_REACH; dx <= SHIFT_REACH; dx++) {
      let score = 0
      let count = 0
      for (let y = SHIFT_REACH; y < height - SHIFT_REACH; y += 2) {
        for (let x = SHIFT_REACH; x < width - SHIFT_REACH; x += 2) {
          score += Math.abs(a[y * width + x] - b[(y + dy) * width + x + dx])
          count++
        }
      }
      score /= count
      // A tie keeps the smaller move, so a flat picture reads as still.
      if (score < bestScore - 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && Math.hypot(dx, dy) < Math.hypot(...best))) {
        bestScore = score
        best = [dx, dy]
      }
    }
  }
  return best
}

/** Reads the sound as it arrives (16-bit, one channel), one loudness each half second. */
export function createSoundMeter(rate = SCAN_SOUND_RATE) {
  const perStep = Math.round((rate * SCAN_STEP_MS) / 1000)
  let pending = new Uint8Array(0)
  let squares = 0
  let count = 0
  const loud: number[] = []
  function close() {
    if (!count) return
    const rms = Math.sqrt(squares / count) / 32768
    loud.push(Math.max(-100, Math.round(20 * Math.log10(Math.max(rms, 1e-5)))))
    squares = 0
    count = 0
  }
  return {
    push(chunk: Uint8Array) {
      const joined = new Uint8Array(pending.length + chunk.length)
      joined.set(pending)
      joined.set(chunk, pending.length)
      const view = new DataView(joined.buffer, joined.byteOffset, joined.byteLength)
      let at = 0
      for (; at + 1 < joined.length; at += 2) {
        const sample = view.getInt16(at, true)
        squares += sample * sample
        count++
        if (count >= perStep) close()
      }
      pending = joined.slice(at)
    },
    finish() {
      close()
      return loud
    },
  }
}
