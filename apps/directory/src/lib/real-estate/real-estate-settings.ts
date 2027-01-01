import { dollars } from "@/lib/jobs/job-fields"
import { DEAL_LABELS, REAL_ESTATE_DAYS, type Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * Properties from owners, in the left ⋮ of Real estate (task real-estate/01, Parts 10 and 12),
 * and the words a poster reads about what the next property costs. One file,
 * so the form, the card and the server say the same thing.
 */

export type RealEstateSettings = {
  /** The listing Types whose owners get the Properties card. None ticked means nobody does. */
  posterTypeIds: string[]
  /** How many properties one listing has up or waiting before the next one costs (Tyler: "2, as jobs"). */
  freeProperties: number
  /** What one more costs, for sale and for rent. Null means it cannot be bought. */
  saleFeeCents: number | null
  rentFeeCents: number | null
  currency: string
  /**
   * The yearly rate the monthly payment estimate starts from, in hundredths
   * of a percent: 479 is 4.79%. Null leaves the estimate off every page (Part 28).
   */
  mortgageRateBps: number | null
}

export const REAL_ESTATE_SETTING_DEFAULTS: RealEstateSettings = {
  posterTypeIds: [],
  freeProperties: 2,
  saleFeeCents: null,
  rentFeeCents: null,
  currency: "cad",
  mortgageRateBps: null,
}

export const FREE_PROPERTIES_MAX = 100
/** Stripe takes nothing under 50 cents. */
export const FEE_MIN_CENTS = 50
export const FEE_MAX_CENTS = 10_000_000

/** The rate box takes from 0.01% to 30%. */
export const MORTGAGE_RATE_MIN_BPS = 1
export const MORTGAGE_RATE_MAX_BPS = 3000

/** How long an approved property waits for its payment before it goes back (Part 12). */
export const UNPAID_DAYS = 14

/**
 * What the next property costs its poster. Decided when it is sent and said
 * before that, so nobody is surprised by a price after an approval.
 */
export type PostingTerms =
  | { kind: "free" }
  | { kind: "pays"; feeCents: number; currency: string; /** 3 for "your third property". Null for the public form. */ nth: number | null }
  | { kind: "full"; words: string }

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"]

/** "third", "eleventh" as "11th". */
export function ordinal(n: number): string {
  if (n >= 1 && n <= ORDINALS.length) return ORDINALS[n - 1]!
  const tens = n % 100
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")
  return `${n}${suffix}`
}

/** "$40", or "US$40" for a site that charges in another currency. */
export function feeText(cents: number, currency: string): string {
  return currency.toLowerCase() === "cad" ? dollars(cents) : `${currency.toUpperCase()} ${dollars(cents)}`
}

/** The line a form shows above Send, or empty when there is nothing to say. */
export function postingTermsWords(terms: PostingTerms, deal: Deal): string {
  if (terms.kind === "full") return terms.words
  if (terms.kind === "free") return ""
  const price = feeText(terms.feeCents, terms.currency)
  const days = `${REAL_ESTATE_DAYS[deal]} days`
  return terms.nth
    ? `This is your ${ordinal(terms.nth)} property. It costs ${price} for ${days}, paid after we approve it.`
    : `${DEAL_LABELS[deal]}: ${price} for ${days}, paid after we approve it.`
}
