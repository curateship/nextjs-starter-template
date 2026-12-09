import { describe, expect, it } from "vitest"

import { rollInRate } from "@/lib/video/roll-in"

describe("a video rolling in ahead of a cut or a blend", () => {
  it("plays faster the further behind it is, at most twice its speed", () => {
    expect(rollInRate(1, 0.25)).toBe(1.5)
    expect(rollInRate(1, 0.1)).toBeCloseTo(1.2)
    expect(rollInRate(1, 3)).toBe(2)
    expect(rollInRate(2, 0.25)).toBe(3)
  })

  it("plays at its own speed when in step, and a little slower when ahead", () => {
    expect(rollInRate(1, 0.01)).toBe(1)
    expect(rollInRate(1, -0.01)).toBe(1)
    expect(rollInRate(1, -0.1)).toBe(0.9)
  })
})
