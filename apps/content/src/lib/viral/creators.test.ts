import { describe, expect, it } from "vitest"

import { formatDuration } from "@/lib/viral/creators"

describe("a video's length", () => {
  it("is minutes and seconds under an hour, and hours from an hour, as YouTube writes it", () => {
    expect(formatDuration(28)).toBe("0:28")
    expect(formatDuration(125)).toBe("2:05")
    expect(formatDuration(3599.6)).toBe("1:00:00")
    expect(formatDuration(7202)).toBe("2:00:02")
    expect(formatDuration(12_000)).toBe("3:20:00")
    expect(formatDuration(null)).toBe("")
  })
})
