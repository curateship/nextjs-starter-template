import { describe, expect, it } from "vitest"

import { applicationDeletedOn } from "./application-fields"

describe("applicationDeletedOn", () => {
  it("is 90 days after the job closed", () => {
    expect(applicationDeletedOn(new Date("2026-12-21T15:00:00Z")).toISOString()).toBe("2027-03-21T15:00:00.000Z")
  })

  it("counts across the end of a short month", () => {
    expect(applicationDeletedOn("2099-01-31T12:00:00Z").toISOString()).toBe("2099-05-01T12:00:00.000Z")
  })

  it("counts a leap day", () => {
    expect(applicationDeletedOn("2096-01-31T12:00:00Z").toISOString()).toBe("2096-04-30T12:00:00.000Z")
  })
})
