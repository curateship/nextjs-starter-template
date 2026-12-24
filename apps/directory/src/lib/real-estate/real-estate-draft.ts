import { looksLikeEmail } from "@/lib/directory/submission-fields"
import { cleanVideoUrl } from "@/lib/real-estate/real-estate-input"
import {
  PAIRED_REAL_ESTATE_DETAILS,
  priceAmountText,
  readPriceAmount,
  REAL_ESTATE_BEDS_MAX,
  REAL_ESTATE_LEASE_MONTHS_MAX,
  REAL_ESTATE_SIZE_MAX,
  type RealEstateDetails,
} from "@/lib/real-estate/real-estate-fields"

/**
 * A property as it is being typed: the same details, with its numbers as the
 * words in their boxes. The dashboard's record and a poster's window both hold
 * one, so both read and refuse the same things.
 */
type TypedNumbers = "priceCents" | "beds" | "baths" | "sizeSqft" | "leaseMonths"

export type RealEstateDraft = Omit<RealEstateDetails, TypedNumbers> & {
  price: string
  beds: string
  baths: string
  size: string
  lease: string
}

const numberText = (value: number | null) => (value === null ? "" : String(value))

export function realEstateDraft({ priceCents, beds, baths, sizeSqft, leaseMonths, ...details }: RealEstateDetails): RealEstateDraft {
  return {
    ...details,
    price: priceAmountText(priceCents),
    beds: numberText(beds),
    baths: numberText(baths),
    size: numberText(sizeSqft),
    lease: numberText(leaseMonths),
  }
}

/** A typed whole number from 0 or 1 up to `max`, null for an empty box, or a refusal in `words`. */
function readWholeNumber(typed: string, min: number, max: number, words: string): number | null {
  const text = typed.replace(/[,\s]/g, "")
  if (!text) return null
  if (!/^\d{1,9}$/.test(text)) throw new Error(words)
  const value = Number(text)
  if (value < min || value > max) throw new Error(words)
  return value
}

/** Typed bathrooms: "2", "2.5" or ".5". Halves count and nothing finer. */
export function readBaths(typed: string): number | null {
  const text = typed.trim()
  if (!text) return null
  const words = "Bathrooms count in halves, like 2 or 2.5."
  if (!/^\d{0,2}(\.[05])?$/.test(text) || text === ".") throw new Error(words)
  const value = Number(text)
  if (value > REAL_ESTATE_BEDS_MAX) throw new Error(words)
  return value
}

/** Typed bedrooms: a number, or "studio" for none. */
export function readBeds(typed: string): number | null {
  if (/^\s*studio\s*$/i.test(typed)) return 0
  return readWholeNumber(typed, 0, REAL_ESTATE_BEDS_MAX, "Bedrooms are a number, like 3. Type 0 for a studio.")
}

export const readSize = (typed: string) =>
  readWholeNumber(typed, 1, REAL_ESTATE_SIZE_MAX, "The size is a number of square feet, like 1450.")

const readLeaseMonths = (typed: string) =>
  readWholeNumber(typed, 1, REAL_ESTATE_LEASE_MONTHS_MAX, "The lease is a number of months, like 12.")

/** The box a refusal is about, so the record can open it. */
export type RealEstateDraftField = "price" | "beds" | "baths" | "size" | "lease" | "video" | "email"

type Read =
  | { details: RealEstateDetails; problem: null }
  | { details: null; problem: string; field: RealEstateDraftField }

/** What was typed as a property's details, or why it cannot be one yet and which box to open. */
export function readRealEstateDraft({ price, beds, baths, size, lease, ...rest }: RealEstateDraft): Read {
  let field: RealEstateDraftField = "price"
  try {
    // In the order the forms show the boxes, so the first refusal is the first box.
    const priceCents = readPriceAmount(price)
    field = "lease"
    const leaseMonths = rest.leaseMonthly ? null : readLeaseMonths(lease)
    field = "beds"
    const bedsRead = readBeds(beds)
    field = "baths"
    const bathsRead = readBaths(baths)
    field = "size"
    const sizeSqft = readSize(size)
    field = "video"
    const videoUrl = cleanVideoUrl(rest.videoUrl)
    field = "email"
    if (rest.enquiryEmail.trim() && !looksLikeEmail(rest.enquiryEmail)) throw new Error("That is not an email address.")
    return {
      details: { ...rest, priceCents, beds: bedsRead, baths: bathsRead, sizeSqft, leaseMonths, videoUrl },
      problem: null,
    }
  } catch (error) {
    return { details: null, problem: (error as Error).message, field }
  }
}

/**
 * The parts of a form that differ from what was last saved, as a save sends
 * them. Every part of a pair goes whenever one changed: ticking "Month to
 * month" saves on its own, and the months alone would be judged against a
 * stored half.
 */
export function changedRealEstateParts<Form extends Partial<Record<keyof RealEstateDetails, unknown>>>(
  was: Partial<Form>,
  next: Form
): Partial<Form> {
  const keys = new Set(
    (Object.keys(next) as (keyof Form)[]).filter((key) => JSON.stringify(next[key]) !== JSON.stringify(was[key]))
  )
  for (const pair of PAIRED_REAL_ESTATE_DETAILS) {
    if (pair.some((key) => keys.has(key))) for (const key of pair) if (key in next) keys.add(key)
  }
  return Object.fromEntries([...keys].map((key) => [key, next[key]])) as Partial<Form>
}
