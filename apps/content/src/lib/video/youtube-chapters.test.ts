import { describe, expect, it } from "vitest"

import { chapterTime } from "@/lib/video/youtube-chapters"

describe("a timestamp's time", () => {
  it("rounds down to the second and writes hours once there are any", () => {
    expect(chapterTime(59_999)).toBe("0:59")
    expect(chapterTime(95_000)).toBe("1:35")
    expect(chapterTime(3_723_000)).toBe("1:02:03")
  })
})
