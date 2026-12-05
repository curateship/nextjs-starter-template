import { describe, expect, it } from "vitest"

import { inUnit } from "@/lib/broadcasts/sequence-wait"

/** Switching a wait between hours and days keeps how long it is. */
describe("a sequence email's wait when its unit changes", () => {
  it("says the same length in the other unit", () => {
    expect(inUnit({ amount: 72, unit: "hours" }, "days")).toEqual({ amount: 3, unit: "days" })
    expect(inUnit({ amount: 2, unit: "days" }, "hours")).toEqual({ amount: 48, unit: "hours" })
  })

  it("rounds hours to the nearest day, never below one", () => {
    expect(inUnit({ amount: 36, unit: "hours" }, "days")).toEqual({ amount: 2, unit: "days" })
    expect(inUnit({ amount: 5, unit: "hours" }, "days")).toEqual({ amount: 1, unit: "days" })
  })

  it("stays inside the 60 day limit", () => {
    expect(inUnit({ amount: 60, unit: "days" }, "hours")).toEqual({ amount: 1440, unit: "hours" })
  })
})
