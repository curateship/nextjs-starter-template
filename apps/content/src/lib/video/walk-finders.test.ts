import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { DEFAULT_WALK_EDIT_SETTINGS } from "@/lib/video/walk-edit-settings"
import { findStretches } from "@/lib/video/walk-finders"
import { createToneMeter } from "@/lib/video/music-tone"
import { createFrameMeter, createLowMeter, createSoundMeter, SCAN_FPS, SCAN_HEIGHT, SCAN_SOUND_RATE, SCAN_STEP_MS, SCAN_WIDTH, type WalkScanMetrics } from "@/lib/video/walk-scan"

const kinds = (scan: WalkScanMetrics, settings = DEFAULT_WALK_EDIT_SETTINGS) =>
  findStretches(scan, settings).map((find) => [find.kind, find.fromMs, find.toMs])

const flat = (length: number, value: number) => Array.from({ length }, () => value)
const scanOf = (parts: Partial<WalkScanMetrics> & { length: number }): WalkScanMetrics => ({
  stepMs: SCAN_STEP_MS,
  bright: parts.bright ?? flat(parts.length, 120),
  sharp: parts.sharp ?? flat(parts.length, 200),
  spread: parts.spread ?? flat(parts.length, 50),
  change: parts.change ?? flat(parts.length, 100),
  jolt: parts.jolt ?? flat(parts.length, 5),
  loud: parts.loud ?? flat(parts.length, -30),
  tone: parts.tone ?? flat(parts.length, 8),
  ...(parts.low ? { low: parts.low } : {}),
})

/** 16-bit sound from a sample maker, as ffmpeg hands it over, read into a scan's loudness and low share. */
function heard(seconds: number, sample: (time: number) => number) {
  const bytes = new Uint8Array(seconds * SCAN_SOUND_RATE * 2)
  const view = new DataView(bytes.buffer)
  for (let index = 0; index < seconds * SCAN_SOUND_RATE; index++) {
    view.setInt16(index * 2, Math.max(-32768, Math.min(32767, Math.round(sample(index / SCAN_SOUND_RATE) * 32767))), true)
  }
  const loud = createSoundMeter()
  const low = createLowMeter()
  // In odd-sized pieces, as a pipe gives them.
  for (let at = 0; at < bytes.length; at += 1_001) {
    loud.push(bytes.subarray(at, at + 1_001))
    low.push(bytes.subarray(at, at + 1_001))
  }
  return { loud: loud.finish(), low: low.finish() }
}

const voice = (time: number) => 0.05 * Math.sin(2 * Math.PI * 300 * time)
const rumble = (time: number) => 0.4 * (Math.sin(2 * Math.PI * 40 * time) + 0.6 * Math.sin(2 * Math.PI * 85 * time))
const onlyWindy = (scan: WalkScanMetrics, settings = DEFAULT_WALK_EDIT_SETTINGS) => kinds(scan, settings).filter(([kind]) => kind === "windy")

describe("the Windy finder", () => {
  it("finds rumble under a tone, where it is, and not the tone alone", () => {
    const sound = heard(60, (time) => voice(time) + (time >= 20 && time < 29 ? rumble(time) : 0))
    expect(sound.low).toHaveLength(sound.loud.length)
    // The tone by itself has next to nothing under 150 cycles; the gust is nearly all of the sound.
    expect(sound.low[10]).toBeLessThan(5)
    expect(sound.low[45]).toBeGreaterThan(90)
    const found = onlyWindy(scanOf({ length: 120, ...sound }))
    expect(found).toHaveLength(1)
    expect(Math.abs(Number(found[0][1]) - 20_000)).toBeLessThanOrEqual(500)
    expect(Math.abs(Number(found[0][2]) - 29_000)).toBeLessThanOrEqual(500)
    expect(onlyWindy(scanOf({ length: 120, ...heard(60, voice) }))).toEqual([])
  })

  it("lists a gust that is also a loud burst once, as Windy", () => {
    const sound = heard(60, (time) => voice(time) + (time >= 20 && time < 29 ? rumble(time) : 0))
    const all = kinds(scanOf({ length: 120, ...sound }))
    expect(all.map(([kind]) => kind)).toEqual(["windy"])
    // With Windy switched off the burst is a Loud row, as before.
    const off = { ...DEFAULT_WALK_EDIT_SETTINGS, finders: { ...DEFAULT_WALK_EDIT_SETTINGS.finders, windy: { on: false, level: "medium" as const } } }
    expect(kinds(scanOf({ length: 120, ...sound }), off).map(([kind]) => kind)).toEqual(["loud"])
  })

  it("lists none on a walk that is windy from end to end", () => {
    expect(onlyWindy(scanOf({ length: 120, ...heard(60, (time) => voice(time) + rumble(time)) }))).toEqual([])
  })

  it("lists none for a file with no sound, or one scanned before the finder, and breaks nothing", () => {
    expect(kinds(scanOf({ length: 120, loud: [], tone: [], low: [] }))).toEqual([])
    const before = scanOf({ length: 120, ...heard(60, (time) => voice(time) + (time >= 20 && time < 29 ? rumble(time) : 0)) })
    delete before.low
    expect(kinds(before).map(([kind]) => kind)).toEqual(["loud"])
  })

  it("finds more at Finds more than at Only the worst", () => {
    // A breeze: the rumble is 8 dB over the walk's usual, which only Finds more lists.
    const sound = heard(60, (time) => voice(time) + 0.07 * rumble(time) * (time >= 20 && time < 29 ? 2.5 : 1))
    const at = (level: "low" | "medium" | "high") =>
      onlyWindy(scanOf({ length: 120, ...sound }), { ...DEFAULT_WALK_EDIT_SETTINGS, finders: { ...DEFAULT_WALK_EDIT_SETTINGS.finders, windy: { on: true, level } } }).length
    expect([at("low"), at("medium"), at("high")]).toEqual([0, 0, 1])
  })
})

describe("the walk finders", () => {
  it("find music only where held notes last the set seconds, and never in a scan made before Music", () => {
    const tone = flat(200, 8)
    for (let i = 40; i < 60; i++) tone[i] = 85 // 10 seconds of a shop's speaker
    for (let i = 100; i < 104; i++) tone[i] = 85 // 2 seconds of a car's radio
    const music = kinds(scanOf({ length: 200, tone }))
    expect(music).toHaveLength(1)
    expect(music[0][0]).toBe("music")
    expect(Math.abs(Number(music[0][1]) - 20_000)).toBeLessThanOrEqual(1_000)
    expect(kinds(scanOf({ length: 200, tone }), { ...DEFAULT_WALK_EDIT_SETTINGS, musicSeconds: 2 })).toHaveLength(2)
    const { tone: _left, ...older } = scanOf({ length: 200, tone })
    expect(kinds(older)).toEqual([])
  })

  it("find no music in a street that hums all along", () => {
    expect(kinds(scanOf({ length: 200, tone: flat(200, 55) }))).toEqual([])
  })

  it("find nothing in a walk that never changes from its usual", () => {
    expect(kinds(scanOf({ length: 200 }))).toEqual([])
  })

  it("find a wait at a light only once it lasts the set seconds", () => {
    const change = flat(200, 100)
    for (let i = 40; i < 56; i++) change[i] = 5 // 8 seconds
    for (let i = 100; i < 108; i++) change[i] = 5 // 4 seconds
    expect(kinds(scanOf({ length: 200, change }))).toEqual([["still", 20_000, 28_000]])
    expect(kinds(scanOf({ length: 200, change }), { ...DEFAULT_WALK_EDIT_SETTINGS, stillSeconds: 3 })).toHaveLength(2)
  })

  it("tell a hand over the lens from a blurry lens, and leave a switched-off finder out", () => {
    const sharp = flat(200, 200)
    const spread = flat(200, 50)
    for (let i = 10; i < 14; i++) [sharp[i], spread[i]] = [20, 5] // hand: soft and even
    for (let i = 60; i < 70; i++) sharp[i] = 60 // wet lens: soft, still uneven
    expect(kinds(scanOf({ length: 200, sharp, spread }))).toEqual([
      ["fumble", 5_000, 7_000],
      ["blurry", 30_000, 35_000],
    ])
    const off = { ...DEFAULT_WALK_EDIT_SETTINGS, finders: { ...DEFAULT_WALK_EDIT_SETTINGS.finders, blurry: { on: false, level: "medium" as const } } }
    expect(kinds(scanOf({ length: 200, sharp, spread }), off)).toEqual([["fumble", 5_000, 7_000]])
  })

  it("find a horn louder than the street around it, and shake that is not the walking bounce", () => {
    const loud = flat(400, -30)
    for (let i = 200; i < 203; i++) loud[i] = -8
    const jolt = flat(400, 5)
    for (let i = 300; i < 310; i++) jolt[i] = 40
    expect(kinds(scanOf({ length: 400, loud, jolt }))).toEqual([
      ["loud", 100_000, 101_500],
      ["shaky", 149_500, 155_500],
    ])
  })
})

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0

describe.skipIf(!hasFfmpeg)("scanning a real file", () => {
  it("finds the black stretch, the held picture and the loud burst in a made-up walk", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "walk-scan-"))
    try {
      const file = path.join(dir, "walk.mp4")
      // 40 seconds of moving test picture: black from 10 to 15, frozen from 22 to 31, a quiet chord from 2 to 9, and a
      // loud tone from 34 to 35, over quiet noise.
      const made = spawnSync("ffmpeg", [
        "-y", "-hide_banner", "-loglevel", "error",
        "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24:duration=40",
        "-f", "lavfi", "-i", "anoisesrc=color=pink:amplitude=0.05:duration=40:sample_rate=48000",
        "-f", "lavfi", "-i", "sine=frequency=800:duration=40:sample_rate=48000",
        "-f", "lavfi", "-i", "sine=frequency=262:duration=40:sample_rate=48000",
        "-f", "lavfi", "-i", "sine=frequency=330:duration=40:sample_rate=48000",
        "-f", "lavfi", "-i", "sine=frequency=392:duration=40:sample_rate=48000",
        "-filter_complex",
        "[0]select='not(between(t,22,31))+eq(n,528)',loop=loop=216:size=1:start=528,setpts=N/24/TB,trim=duration=40,drawbox=color=black:t=fill:enable='between(t,10,15)'[v];" +
          "[2]volume=enable='not(between(t,34,35))':volume=0[s];" +
          "[3][4][5]amix=inputs=3:normalize=0,volume=0.4,volume=enable='not(between(t,2,9))':volume=0[c];" +
          "[1][s][c]amix=inputs=3:normalize=0[a]",
        "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", file,
      ])
      expect(made.status, String(made.stderr)).toBe(0)
      const picture = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-an", "-vf", `fps=${SCAN_FPS},scale=${SCAN_WIDTH}:${SCAN_HEIGHT},format=gray`, "-f", "rawvideo", "pipe:1"], { maxBuffer: 1 << 28 })
      const sound = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(SCAN_SOUND_RATE), "-f", "s16le", "pipe:1"], { maxBuffer: 1 << 28 })
      const frames = createFrameMeter()
      // In uneven pieces, as a pipe gives them.
      for (let at = 0; at < picture.stdout.length; at += 7_001) frames.push(picture.stdout.subarray(at, at + 7_001))
      const soundMeter = createSoundMeter()
      const toneMeter = createToneMeter()
      const lowMeter = createLowMeter()
      for (let at = 0; at < sound.stdout.length; at += 3_333) {
        soundMeter.push(sound.stdout.subarray(at, at + 3_333))
        toneMeter.push(sound.stdout.subarray(at, at + 3_333))
        lowMeter.push(sound.stdout.subarray(at, at + 3_333))
      }
      const scan: WalkScanMetrics = { stepMs: SCAN_STEP_MS, ...frames.finish(), loud: soundMeter.finish(), tone: toneMeter.finish(), low: lowMeter.finish() }
      // The worker's own reader gives the same numbers from the same file.
      const { scanFile } = await import("@/server/video/walk-scan")
      expect(await scanFile(file, true)).toEqual(scan)
      expect(scan.bright).toHaveLength(80)
      const finds = findStretches(scan, DEFAULT_WALK_EDIT_SETTINGS)
      const near = (kind: string, fromS: number, toS: number) =>
        finds.some((find) => find.kind === kind && Math.abs(find.fromMs - fromS * 1000) <= 1000 && Math.abs(find.toMs - toS * 1000) <= 1000)
      expect(near("dark", 10, 15), JSON.stringify(finds)).toBe(true)
      expect(near("still", 22, 31), JSON.stringify(finds)).toBe(true)
      expect(near("loud", 34, 35), JSON.stringify(finds)).toBe(true)
      expect(near("music", 2, 9), JSON.stringify(finds)).toBe(true)
      // One loud tone is a single held pitch, not music.
      expect(finds.filter((find) => find.kind === "music"), JSON.stringify(scan.tone)).toHaveLength(1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }, 60_000)
})
