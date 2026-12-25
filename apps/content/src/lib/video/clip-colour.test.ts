import { spawnSync } from "node:child_process"
import { describe, expect, it } from "vitest"

import {
  clipColour,
  colourEqFilter,
  colourMatrix,
  isColourTouched,
  UNTOUCHED_COLOUR,
  warmthFilter,
  type ClipColour,
} from "./clip-colour"

// What the preview's matrix does to one red, green, blue pixel from 0 to 255.
function applyMatrix(matrix: number[], rgb: [number, number, number]) {
  return [0, 1, 2].map((row) => {
    const [r, g, b, , constant] = matrix.slice(row * 5, row * 5 + 5)
    const value =
      r * (rgb[0] / 255) + g * (rgb[1] / 255) + b * (rgb[2] / 255) + constant
    return Math.min(255, Math.max(0, value * 255))
  })
}

describe("clipColour", () => {
  it("reads a clip with nothing set as untouched", () => {
    expect(clipColour({})).toEqual(UNTOUCHED_COLOUR)
    expect(isColourTouched(clipColour({}))).toBe(false)
  })

  it("reads any one setting as touched", () => {
    expect(isColourTouched(clipColour({ saturation: 0 }))).toBe(true)
  })
})

describe("colourEqFilter", () => {
  it("adds no filter at all for a clip left alone", () => {
    expect(colourEqFilter(UNTOUCHED_COLOUR)).toBeNull()
  })

  it("nudges brightness so eq lands on the hundredth asked for", () => {
    expect(
      colourEqFilter({ brightness: -0.2, contrast: 0.7, saturation: 1.3, warmth: 0 })
    ).toBe("eq=brightness=-0.199999:contrast=0.7:saturation=1.3")
  })
})

describe("colourMatrix", () => {
  it("leaves every pixel alone when nothing is set", () => {
    expect(colourMatrix(UNTOUCHED_COLOUR)).toEqual([
      1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
    ])
  })

  // ffmpeg's eq at brightness 0.1 lifted the pixel 64, 128, 192 to 93, 157,
  // 222: 25 luma levels, which is 29 on each channel.
  it("lifts a pixel by what eq was measured lifting it", () => {
    const lifted = applyMatrix(
      colourMatrix({ brightness: 0.1, contrast: 1, saturation: 1, warmth: 0 }),
      [64, 128, 192]
    )
    expect(lifted.map(Math.round)).toEqual([93, 157, 221])
  })

  it("turns every colour grey at saturation 0 without moving its light", () => {
    const grey = applyMatrix(
      colourMatrix({ brightness: 0, contrast: 1, saturation: 0, warmth: 0 }),
      [200, 40, 40]
    )
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThan(4)
    const light = 0.299 * 200 + 0.587 * 40 + 0.114 * 40
    expect(Math.abs(grey[1] - light)).toBeLessThan(3)
  })

  it("spreads light and dark apart around the middle with contrast", () => {
    const matrix = colourMatrix({ brightness: 0, contrast: 1.5, saturation: 1, warmth: 0 })
    const [dark] = applyMatrix(matrix, [60, 60, 60])
    const [light] = applyMatrix(matrix, [190, 190, 190])
    expect(dark).toBeLessThan(60)
    expect(light).toBeGreaterThan(190)
  })

  it("never touches alpha", () => {
    expect(
      colourMatrix({ brightness: 0.3, contrast: 1.8, saturation: 0.2, warmth: 0 }).slice(
        15
      )
    ).toEqual([0, 0, 0, 1, 0])
  })
})

describe("warmth", () => {
  const warm = (warmth: number, rest: Partial<ClipColour> = {}): ClipColour => ({ ...UNTOUCHED_COLOUR, ...rest, warmth })

  it("is one filter of its own, and adds no eq", () => {
    expect(warmthFilter(UNTOUCHED_COLOUR)).toBeNull()
    expect(warmthFilter(warm(0.5))).toContain("colorcorrect=")
    expect(colourEqFilter(warm(0.5))).toBeNull()
    expect(isColourTouched(warm(0.01))).toBe(true)
  })

  it("turns grey orange one way and blue the other, as light as it was, and leaves black alone", () => {
    const light = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b
    const orange = applyMatrix(colourMatrix(warm(0.5)), [128, 128, 128])
    const blue = applyMatrix(colourMatrix(warm(-0.5)), [128, 128, 128])
    expect(orange[0]).toBeGreaterThan(136)
    expect(orange[2]).toBeLessThan(100)
    expect(blue[0]).toBeLessThan(120)
    expect(blue[2]).toBeGreaterThan(156)
    expect(Math.abs(light(orange) - 128)).toBeLessThan(1)
    expect(Math.abs(light(blue) - 128)).toBeLessThan(1)
    for (const channel of applyMatrix(colourMatrix(warm(1)), [0, 0, 0])) expect(channel).toBeLessThan(1)
  })
})

// The export's own filters on 125 colours, against the preview's matrix. The
// numbers are read as light and colour channels and turned into red, green and
// blue here, so nothing but the filters rounds them.
describe.skipIf(spawnSync("ffmpeg", ["-version"]).status !== 0)("the preview against the export", () => {
  const STEPS = [0, 64, 128, 192, 255]
  const PATCHES = STEPS.flatMap((r) => STEPS.flatMap((g) => STEPS.map((b) => [r, g, b] as [number, number, number])))
  const SIDE = 8

  /** Each patch after the filters, and as it went into them. */
  function throughFfmpeg(filters: string, format: string) {
    const row = Buffer.from(PATCHES.flatMap((patch) => Array.from({ length: SIDE }, () => patch).flat()))
    const read = (chain: string) => {
      const made = spawnSync("ffmpeg", [
        "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${PATCHES.length * SIDE}x${SIDE}`, "-i", "pipe:0",
        "-vf", `${chain},format=yuv444p`, "-f", "rawvideo", "pipe:1",
      ], { input: Buffer.concat(Array.from({ length: SIDE }, () => row)) })
      if (made.status !== 0) throw new Error(made.stderr.toString())
      const plane = PATCHES.length * SIDE * SIDE
      return PATCHES.map((_, index) => {
        const at = PATCHES.length * SIDE * (SIDE / 2) + index * SIDE + SIDE / 2
        const light = (made.stdout[at] - 16) / 219
        const blue = (made.stdout[at + plane] - 128) / 224
        const red = (made.stdout[at + plane * 2] - 128) / 224
        return [light + 1.402 * red, light - 0.344136 * blue - 0.714136 * red, light + 1.772 * blue].map((value) => value * 255)
      })
    }
    return { before: read(`format=${format}`), after: read(`format=${format},${filters}`) }
  }

  const settings: ClipColour[] = [
    { ...UNTOUCHED_COLOUR, warmth: 1 },
    { ...UNTOUCHED_COLOUR, warmth: -1 },
    { ...UNTOUCHED_COLOUR, warmth: 0.2 },
    { ...UNTOUCHED_COLOUR, warmth: -0.2 },
    { brightness: 0.1, contrast: 1.2, saturation: 1.2, warmth: 0.25 },
    { brightness: -0.1, contrast: 0.9, saturation: 0.8, warmth: -0.25 },
  ]

  it.each([
    ...settings.map((colour) => ["yuv420p", colour] as const),
    ["yuv444p", settings[4]] as const,
    ["yuv420p10le", settings[2]] as const,
  ])("%s %o is within 3 levels on every colour neither cuts off", (format, colour) => {
    const filters = [warmthFilter(colour), colourEqFilter(colour)].filter(Boolean).join(",")
    const { before, after } = throughFfmpeg(filters, format)
    const matrix = colourMatrix(colour)
    let worst = 0
    let compared = 0
    before.forEach((from, index) => {
      const expected = [0, 1, 2].map(
        (row) => matrix[row * 5] * from[0] + matrix[row * 5 + 1] * from[1] + matrix[row * 5 + 2] * from[2] + matrix[row * 5 + 4] * 255
      )
      // Past black or white both ends cut the colour off, each in its own channels.
      if ([...expected, ...from].some((value) => value < -1 || value > 256)) return
      compared += 1
      expected.forEach((value, channel) => {
        worst = Math.max(worst, Math.abs(after[index][channel] - value))
      })
    })
    expect(compared).toBeGreaterThan(20)
    expect(worst).toBeLessThanOrEqual(3)
  })
})
