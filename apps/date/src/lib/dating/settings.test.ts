import { describe, expect, it } from "vitest"

import { replyWaitWords } from "@/lib/dating/settings"

describe("how long the AI waits before a reply", () => {
  it("says the unit once when both are in it, and both units when they differ", () => {
    expect(replyWaitWords(10, 90)).toBe("10 to 90 min")
    expect(replyWaitWords(60, 120)).toBe("1 to 2 hours")
    expect(replyWaitWords(5, 1_440)).toBe("5 min to 24 hours")
    expect(replyWaitWords(45, 60)).toBe("45 min to 1 hour")
  })
})
