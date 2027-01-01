import { expect, it } from "vitest"

import { waitedText, waitedTooLong, waitingWords } from "@/lib/format/waiting"

it("counts whole days, and stands out from the third", () => {
  const now = new Date("2099-01-10T12:00:00Z").getTime()
  const ago = (days: number) => new Date(now - days * 24 * 60 * 60 * 1000)
  expect([0, 1, 4].map((days) => waitedText(ago(days), now))).toEqual(["Today", "1 day", "4 days"])
  expect([0, 1, 4].map((days) => waitingWords(ago(days), now))).toEqual(["Waiting since today", "Waiting 1 day", "Waiting 4 days"])
  expect([2.9, 3].map((days) => waitedTooLong(ago(days), now))).toEqual([false, true])
  // A clock that is a little ahead never counts below zero.
  expect(waitedText(ago(-1), now)).toBe("Today")
})
