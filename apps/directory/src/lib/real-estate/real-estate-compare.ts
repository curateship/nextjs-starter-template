import { DEAL_LABELS, type Deal } from "@/lib/real-estate/real-estate-fields"

/**
 * Compare properties (task real-estate/01, Part 29): what one column of the
 * side-by-side page holds, already in a visitor's words. It lives here because
 * a browser-side file may not import `@/server/*`, not even for a type.
 */

/** The most properties one comparison holds. */
export const COMPARE_MOST = 4

export type ComparedRealEstate = {
  id: string
  slug: string
  title: string
  deal: Deal
  /** Empty while it is up. "Sold", "Rented" or "No longer available" after, and then it has no price. */
  ended: string
  /** Empty once it is no longer available. */
  image: string
  building: boolean
  /** "$899,000" or "$2,400 a month". Empty on an ended one. */
  price: string
  /** One answer per row of the page, each empty when nobody said. */
  beds: string
  baths: string
  size: string
  kind: string
  neighbourhood: string
  /** "3 units free" on a building that is up, and empty on anything else. */
  units: string
  /** A rental's own answers. All empty on a sale. */
  freeFrom: string
  lease: string
  furnished: string
  pets: string
  includes: string
}

/**
 * What is being compared, in the line over the columns: "2 properties for
 * sale", or "3 properties, 1 sold" once one has ended, because a home that is
 * sold is not for sale. Empty with nothing to compare.
 */
export function comparedText(properties: Pick<ComparedRealEstate, "deal" | "ended">[]): string {
  const [first] = properties
  if (!first) return ""
  const count = properties.length === 1 ? "1 property" : `${properties.length} properties`
  const ended = properties.map((property) => property.ended.toLowerCase()).filter(Boolean)
  if (!ended.length) return `${count} ${DEAL_LABELS[first.deal].toLowerCase()}`
  if (properties.length === 1) return `${count}, ${ended[0]}`
  const each = [...new Set(ended)].map((words) => `${ended.filter((other) => other === words).length} ${words}`)
  return [count, ...each].join(", ")
}

/** The answers the page lists down each column, each a line of words. */
type ComparedAnswer =
  | "beds"
  | "baths"
  | "size"
  | "kind"
  | "neighbourhood"
  | "units"
  | "freeFrom"
  | "lease"
  | "furnished"
  | "pets"
  | "includes"

/**
 * The rows of the page, in order: the words beside each, and which answer it
 * reads. A row nobody in the comparison has an answer for is left out, which
 * is what keeps a rental's rows off a comparison of homes for sale.
 */
export const COMPARE_ROWS: { label: string; key: ComparedAnswer }[] = [
  { label: "Bedrooms", key: "beds" },
  { label: "Bathrooms", key: "baths" },
  { label: "Size", key: "size" },
  { label: "Type", key: "kind" },
  { label: "Neighbourhood", key: "neighbourhood" },
  { label: "Units", key: "units" },
  { label: "Free from", key: "freeFrom" },
  { label: "Lease", key: "lease" },
  { label: "Furnished", key: "furnished" },
  { label: "Pets", key: "pets" },
  { label: "Rent includes", key: "includes" },
]
