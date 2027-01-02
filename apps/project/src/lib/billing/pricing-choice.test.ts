import { describe, expect, it } from "vitest"

import {
  readPricingChoice,
  readRegistrationChoice,
} from "@/lib/billing/pricing-choice"

describe("pricing choice search", () => {
  it("keeps a valid plan and billing period", () => {
    expect(readPricingChoice({ plan: "team-pro", interval: "yearly" })).toEqual(
      { plan: "team-pro", interval: "yearly" }
    )
  })

  it("drops malformed values instead of trusting the address bar", () => {
    expect(
      readPricingChoice({ plan: "../../admin", interval: "sometimes" })
    ).toEqual({ plan: undefined, interval: undefined })
  })
})

describe("registration choice search", () => {
  it("keeps the pricing choice and a carried email", () => {
    expect(
      readRegistrationChoice({
        plan: "pro",
        interval: "monthly",
        email: "ada@example.com",
      })
    ).toEqual({
      plan: "pro",
      interval: "monthly",
      email: "ada@example.com",
    })
  })

  it("keeps the page to go back to, and only one inside the app", () => {
    expect(readRegistrationChoice({ redirect: "/room/abc?x=1" })).toEqual({
      redirect: "/room/abc?x=1",
    })
    expect(readRegistrationChoice({ redirect: "https://evil.com" })).toEqual({})
    for (const redirect of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n\\evil.com"])
      // Named and empty: left out, the router puts the raw address back.
      expect(readRegistrationChoice({ redirect })).toHaveProperty("redirect", undefined)
  })

  it("drops an old invite link's code so the page opens as a plain signup", () => {
    expect(readRegistrationChoice({ ref: "a".repeat(32) })).toEqual({
      plan: undefined,
      interval: undefined,
    })
  })
})
