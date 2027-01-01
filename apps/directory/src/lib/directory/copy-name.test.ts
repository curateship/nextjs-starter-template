import { describe, expect, it } from "vitest"

import { copyName } from "@/lib/directory/copy-name"

describe("copyName", () => {
  it("numbers the second copy where names are unique, whatever the capitals", () => {
    expect(copyName("Bar", 60)).toBe("Bar (copy)")
    expect(copyName("Bar", 60, ["Bar", "BAR (COPY)"])).toBe("Bar (copy 2)")
  })

  it("cuts a long name so the ending fits", () => {
    const long = "x".repeat(60)
    const first = copyName(long, 60)
    const second = copyName(long, 60, [first])
    expect([first.length, second.length]).toEqual([60, 60])
    expect(second.endsWith(" (copy 2)")).toBe(true)
  })
})
