import { describe, expect, it } from "vitest"

import { createToneMeter, withToneInStep } from "@/lib/video/music-tone"
import type { WalkScanMetrics } from "@/lib/video/walk-scan"

const RATE = 8000

/** Two seconds of 16-bit sound from a sample maker, as ffmpeg hands it over. */
function sound(seconds: number, sample: (time: number) => number) {
  const bytes = new Uint8Array(seconds * RATE * 2)
  const view = new DataView(bytes.buffer)
  for (let index = 0; index < seconds * RATE; index++) {
    view.setInt16(index * 2, Math.max(-32768, Math.min(32767, Math.round(sample(index / RATE) * 32767))), true)
  }
  return bytes
}

function measure(bytes: Uint8Array) {
  const meter = createToneMeter(RATE)
  // In odd-sized pieces, as a pipe gives them, so a sample split between two pieces is kept.
  for (let at = 0; at < bytes.length; at += 1001) meter.push(bytes.subarray(at, at + 1001))
  return meter.finish()
}

// The same noise every run, so the test never flickers.
function noiseMaker(seed = 7) {
  let state = seed
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648
    return state / 2147483648 - 0.5
  }
}

describe("the music measure", () => {
  it("gives one number each half second", () => {
    expect(measure(sound(4, () => 0))).toHaveLength(8)
  })

  it("keeps time with the file, so music late in a walk is found where it plays", () => {
    const chord = (time: number) => (time < 280 || time >= 290 ? 0 : 0.2 * (Math.sin(2 * Math.PI * 262 * time) + Math.sin(2 * Math.PI * 330 * time) + Math.sin(2 * Math.PI * 392 * time)))
    const tone = measure(sound(300, chord))
    expect(tone).toHaveLength(600)
    const heard = tone.flatMap((value, step) => (value > 50 ? [step / 2] : []))
    expect(heard[0]).toBeCloseTo(280, 0)
    expect(heard[heard.length - 1]).toBeCloseTo(289.5, 0)
  })

  it("puts the music of a scan made before that back where it plays", () => {
    // 600 half seconds of loudness, and 586 numbers of 0.512 seconds each, high from 280 seconds.
    const old = Array.from({ length: 586 }, (_, index) => (index * 0.512 >= 280 ? 90 : 0))
    const scan = { stepMs: 500, loud: Array.from({ length: 600 }, () => -30), tone: old } as unknown as WalkScanMetrics
    const { tone } = withToneInStep(scan)
    expect(tone).toHaveLength(600)
    expect(tone!.findIndex((value) => value > 0) / 2).toBeCloseTo(280, 0)
    const inStep = { ...scan, tone }
    expect(withToneInStep(inStep)).toBe(inStep)
  })

  it("is high for held notes, such as a chord from a shop's speaker", () => {
    const chord = (time: number) => 0.2 * (Math.sin(2 * Math.PI * 262 * time) + Math.sin(2 * Math.PI * 330 * time) + Math.sin(2 * Math.PI * 392 * time))
    const tone = measure(sound(4, chord))
    expect(Math.min(...tone.slice(1))).toBeGreaterThan(70)
  })

  it("is low for a street's noise and for silence", () => {
    const noise = noiseMaker()
    expect(Math.max(...measure(sound(4, () => noise() * 0.6)))).toBeLessThan(20)
    expect(Math.max(...measure(sound(4, () => 0)))).toBe(0)
  })

  it("hears the chord through the street's noise", () => {
    const noise = noiseMaker()
    const both = (time: number) => 0.15 * (Math.sin(2 * Math.PI * 262 * time) + Math.sin(2 * Math.PI * 330 * time) + Math.sin(2 * Math.PI * 392 * time)) + noise() * 0.3
    const tone = measure(sound(4, both))
    expect(Math.min(...tone.slice(1))).toBeGreaterThan(50)
  })
})
