import { describe, expect, it } from "vitest"

import { monthlyPaymentCents, readEstimateNumber } from "@/lib/real-estate/payment-estimate"

/**
 * The monthly payment sum (task real-estate/01, Part 28), held to figures
 * published in Canada: the Financial Consumer Agency of Canada's mortgage
 * calculator gives $581.60 a month on $100,000 at 5% over 25 years, and a
 * lender's table gives $2,908 on $500,000 at the same rate and length.
 */
describe("monthlyPaymentCents", () => {
  const borrowed = (dollars: number, ratePercent: number, years: number) =>
    monthlyPaymentCents({ priceCents: dollars * 100, downPercent: 0, ratePercent, years })

  it("matches the figures Canadian calculators publish", () => {
    expect(borrowed(100_000, 5, 25)).toBe(581_60)
    expect(Math.round(borrowed(500_000, 5, 25)! / 100)).toBe(2_908)
    // Dividing the yearly rate by twelve, as an American calculator does, reads a few dollars high.
    const american = (100_000 * (0.05 / 12)) / (1 - Math.pow(1 + 0.05 / 12, -300))
    expect(american).toBeGreaterThan(584)
  })

  it("takes the down payment off what is borrowed", () => {
    // $500,000 with 20% down borrows $400,000.
    expect(monthlyPaymentCents({ priceCents: 500_000_00, downPercent: 20, ratePercent: 5, years: 25 })).toBe(borrowed(400_000, 5, 25))
    expect(Math.round(borrowed(400_000, 5, 25)! / 100)).toBe(2_326)
  })

  it("spreads a loan with no interest evenly, and gives no figure for answers that cannot make one", () => {
    expect(borrowed(120_000, 0, 10)).toBe(1_000_00)
    expect(monthlyPaymentCents({ priceCents: 500_000_00, downPercent: 100, ratePercent: 5, years: 25 })).toBeNull()
    expect(monthlyPaymentCents({ priceCents: 500_000_00, downPercent: 20, ratePercent: 31, years: 25 })).toBeNull()
    expect(monthlyPaymentCents({ priceCents: 500_000_00, downPercent: 20, ratePercent: 5, years: 0 })).toBeNull()
    expect(monthlyPaymentCents({ priceCents: 0, downPercent: 20, ratePercent: 5, years: 25 })).toBeNull()
    expect(monthlyPaymentCents({ priceCents: 500_000_00, downPercent: Number.NaN, ratePercent: 5, years: 25 })).toBeNull()
  })
})

describe("readEstimateNumber", () => {
  it("reads a typed number, with or without a percent sign", () => {
    expect(readEstimateNumber(" 4.79% ")).toBe(4.79)
    expect(readEstimateNumber("25")).toBe(25)
    expect(readEstimateNumber("")).toBeNull()
    expect(readEstimateNumber("five")).toBeNull()
    expect(readEstimateNumber("-5")).toBeNull()
  })
})
