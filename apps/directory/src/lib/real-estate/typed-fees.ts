import {
  FEE_MAX_CENTS,
  FEE_MIN_CENTS,
  FREE_PROPERTIES_MAX,
  MORTGAGE_RATE_MAX_BPS,
  MORTGAGE_RATE_MIN_BPS,
} from "@/lib/real-estate/real-estate-settings"

/** What is typed in the boxes of Property fees and Payment rate, and back again. */

export const priceBox = (cents: number | null) => (cents === null ? "" : String(cents / 100))

/** A typed price in cents, null for an empty box, or "wrong" for anything that is not a price. "$40" and "40" are the same. */
export function readPrice(text: string): number | null | "wrong" {
  const typed = text.trim().replace(/^[$€£]\s*/, "")
  if (!typed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(typed)) return "wrong"
  const cents = Math.round(Number(typed) * 100)
  return cents >= FEE_MIN_CENTS && cents <= FEE_MAX_CENTS ? cents : "wrong"
}

export const rateBox = (bps: number | null) => (bps === null ? "" : String(bps / 100))

/** A typed yearly rate in hundredths of a percent, null for an empty box, or "wrong". */
export function readRate(text: string): number | null | "wrong" {
  const typed = text.trim().replace(/%$/, "").trim()
  if (!typed) return null
  if (!/^\d+(?:\.\d{1,2})?$/.test(typed)) return "wrong"
  const bps = Math.round(Number(typed) * 100)
  return bps >= MORTGAGE_RATE_MIN_BPS && bps <= MORTGAGE_RATE_MAX_BPS ? bps : "wrong"
}

/** A typed whole number of free properties, or "wrong". */
export function readFree(text: string): number | "wrong" {
  const typed = text.trim()
  const count = Number(typed)
  return typed && Number.isInteger(count) && count >= 0 && count <= FREE_PROPERTIES_MAX ? count : "wrong"
}

/** A typed currency as it is saved, or "wrong", which three letters can never spell. */
export function readCurrency(text: string): string {
  const typed = text.trim().toLowerCase()
  return /^[a-z]{3}$/.test(typed) ? typed : "wrong"
}
