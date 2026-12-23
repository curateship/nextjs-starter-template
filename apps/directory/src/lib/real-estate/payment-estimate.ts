/**
 * The monthly payment estimate on a property for sale (task real-estate/01,
 * Part 28). The sum runs in the visitor's browser: nothing typed into the
 * boxes is sent or stored.
 *
 * A fixed-rate mortgage in Canada is compounded twice a year, not monthly, so
 * the monthly rate is not the yearly rate over twelve. It is the rate that,
 * compounded six times, gives half the yearly rate. This is the sum the
 * Canadian banks' own calculators use, and one using a twelfth would read a
 * few dollars high on every figure.
 */

/** Where the boxes start (Tyler, 22 Dec 2026: "20% down, 25 years"). */
export const ESTIMATE_DOWN_PERCENT = 20
export const ESTIMATE_YEARS = 25

/** The longest a box takes. Canadian lenders stop at 30 years. A few elsewhere go to 40. */
export const ESTIMATE_MAX_YEARS = 40

export type PaymentEstimateInput = {
  priceCents: number
  /** 0 to under 100. */
  downPercent: number
  /** The yearly rate in percent: 4.79. Zero is a loan with no interest. */
  ratePercent: number
  years: number
}

/**
 * The monthly payment in cents, or null when the answers cannot make one: no
 * price, a down payment that is all of it or more, or a number out of range.
 */
export function monthlyPaymentCents({ priceCents, downPercent, ratePercent, years }: PaymentEstimateInput): number | null {
  if (![priceCents, downPercent, ratePercent, years].every(Number.isFinite)) return null
  if (priceCents <= 0 || downPercent < 0 || downPercent >= 100) return null
  if (ratePercent < 0 || ratePercent > 30 || years < 1 || years > ESTIMATE_MAX_YEARS) return null
  const borrowed = priceCents * (1 - downPercent / 100)
  const payments = Math.round(years * 12)
  const monthly = Math.pow(1 + ratePercent / 100 / 2, 1 / 6) - 1
  if (monthly === 0) return Math.round(borrowed / payments)
  return Math.round((borrowed * monthly) / (1 - Math.pow(1 + monthly, -payments)))
}

/** A typed number, or null for an empty box and for words. A trailing "%" is allowed. */
export function readEstimateNumber(text: string): number | null {
  const typed = text.trim().replace(/%$/, "").trim()
  return /^\d+(?:\.\d+)?$/.test(typed) ? Number(typed) : null
}
