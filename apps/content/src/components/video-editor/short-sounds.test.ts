import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { EditorClip } from "@/components/video-editor/editor-store"
import { ShortSounds } from "@/components/video-editor/short-sounds"

const start = vi.fn()
const stop = vi.fn()

class FakeContext {
  state = "running"
  currentTime = 10
  destination = {}
  decodeAudioData = async () => ({})
  createBufferSource = () => ({ buffer: null, connect: (next: unknown) => next, start, stop })
  createGain = () => ({ gain: { value: 1 }, connect: (next: unknown) => next })
  close = async () => undefined
}

const click = {
  id: "click",
  kind: "audio",
  name: "Click",
  url: "/sounds/click.mp3",
  sourceDurationMs: 40,
  startMs: 1_000,
  durationMs: 40,
  trimStartMs: 0,
} as EditorClip
const at = (clip: EditorClip) => [{ clip, volume: 1 }]

beforeEach(() => {
  start.mockClear()
  stop.mockClear()
  vi.stubGlobal("AudioContext", FakeContext)
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }))
})
afterEach(() => vi.unstubAllGlobals())

async function ready(clip: EditorClip) {
  const sounds = new ShortSounds()
  sounds.prepare(clip)
  await vi.waitFor(() => expect(sounds.plays(clip)).toBe(true))
  return sounds
}

describe("short sounds", () => {
  it("hands a click over just before its moment, once", async () => {
    const sounds = await ready(click)
    sounds.sync(at(click), 800, true)
    expect(start).not.toHaveBeenCalled()
    sounds.sync(at(click), 950, true)
    sounds.sync(at(click), 1_010, true)
    expect(start).toHaveBeenCalledTimes(1)
    const [when, from, length] = start.mock.calls[0]
    expect(when).toBeCloseTo(10.05)
    expect(from).toBe(0)
    expect(length).toBeCloseTo(0.04)
  })

  it("lets a click end by itself, and stops it on pause or a jump", async () => {
    const sounds = await ready(click)
    sounds.sync(at(click), 1_000, true)
    sounds.sync([], 1_050, true)
    expect(stop).not.toHaveBeenCalled()

    sounds.sync(at(click), 1_000, true)
    sounds.sync(at(click), 1_010, false)
    expect(stop).toHaveBeenCalledTimes(1)

    sounds.sync(at(click), 1_010, true)
    sounds.sync(at(click), 1_000, true)
    expect(stop).toHaveBeenCalledTimes(2)
    expect(start).toHaveBeenCalledTimes(4)
  })

  it("stops a sound whose clip is deleted while it plays", async () => {
    const sounds = await ready(click)
    sounds.sync(at(click), 1_000, true)
    sounds.sync([], 1_020, true)
    expect(stop).toHaveBeenCalledTimes(1)
  })

  it("leaves the sound output shut when the editor closes while a file is read", async () => {
    const opened = vi.fn()
    vi.stubGlobal("AudioContext", class extends FakeContext {
      constructor() {
        super()
        opened()
      }
    })
    const sounds = new ShortSounds()
    sounds.prepare(click)
    sounds.dispose()
    await new Promise((done) => setTimeout(done))
    expect(opened).not.toHaveBeenCalled()
    expect(sounds.plays(click)).toBe(false)
  })

  it("starts part way in when play starts part way in", async () => {
    const whoosh = { ...click, sourceDurationMs: 700, durationMs: 500, trimStartMs: 100 }
    const sounds = await ready(whoosh)
    sounds.sync(at(whoosh), 1_200, true)
    const [, from, length] = start.mock.calls[0]
    expect(from).toBeCloseTo(0.3)
    expect(length).toBeCloseTo(0.3)
  })

  it("leaves long, looped and sped-up sounds, and files it can't read, to their elements", async () => {
    const sounds = new ShortSounds()
    for (const other of [
      { ...click, sourceDurationMs: 60_000 },
      { ...click, sourceDurationMs: undefined },
      { ...click, loop: true },
      { ...click, speed: 2 },
    ]) {
      sounds.prepare(other)
      expect(sounds.plays(other)).toBe(false)
    }
    vi.stubGlobal("fetch", async () => ({ ok: false }))
    sounds.prepare(click)
    await Promise.resolve()
    expect(sounds.plays(click)).toBe(false)
  })
})
