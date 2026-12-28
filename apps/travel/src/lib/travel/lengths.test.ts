import { describe, expect, it } from "vitest"

import { parseLength } from "@/lib/travel/lengths"

describe("a typed length (Travel features 9, part 35)", () => {
  it.each([
    ["1h 45m", 105], ["1h45", 105], ["1:45", 105], ["1.5h", 90], ["1,5 h", 90], ["2 hours", 120], ["45m", 45], ["45 min", 45], ["45", 45], ["24h", 1440],
    ["4", 240], ["2.5", 150], ["12", 720], ["13", 13],
  ])("reads %s", (text, minutes) => expect(parseLength(text)).toBe(minutes))

  it.each(["", "soon", "0", "4m", "25h", "1:75", "-30"])("refuses %s", (text) => expect(parseLength(text)).toBeNull())
})
