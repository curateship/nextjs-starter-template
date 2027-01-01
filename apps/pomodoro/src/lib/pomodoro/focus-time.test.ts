import { describe, expect, it } from "vitest"

import { formatFocusTime } from "@/lib/pomodoro/focus-time"

describe("focus time", () => {
  it.each([
    [0, "0m"],
    [45, "45s"],
    [2_700, "45m"],
    [7_200, "2h"],
    [7_500, "2h 5m"],
    // In hours, never "1d 2h".
    [93_900, "26h 5m"],
    [4_334_700, "1,204h 5m"],
  ])("%i seconds reads %s", (seconds, words) => {
    expect(formatFocusTime(seconds)).toBe(words)
  })
})
