/**
 * A listing's Type: what kind of place it is, such as Restaurant or Dentist
 * (Tyler, 21 Dec 2026: "Add a new field called "Type""). Each site keeps its
 * own list on the Types row of the Listings dashboard. The nine colours are
 * Travel's activity types' (`apps/travel/src/lib/travel/activity-types.ts`).
 */

/** A type's colour is a label people pick, so it keeps its own hue in both themes. */
export const LISTING_TYPE_COLORS = ["slate", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"] as const

export type ListingTypeColor = (typeof LISTING_TYPE_COLORS)[number]

export const LISTING_TYPE_COLOR_LABELS: Record<ListingTypeColor, string> = {
  slate: "Grey",
  red: "Red",
  orange: "Orange",
  amber: "Yellow",
  green: "Green",
  teal: "Teal",
  blue: "Blue",
  violet: "Purple",
  pink: "Pink",
}

/** A light wash of the colour behind the type's name. Written out in full so Tailwind finds them. */
export const LISTING_TYPE_COLOR_CHIPS: Record<ListingTypeColor, string> = {
  slate: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
  red: "bg-red-500/15 text-red-700 dark:text-red-300",
  orange: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  green: "bg-green-600/15 text-green-700 dark:text-green-300",
  teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  pink: "bg-pink-500/15 text-pink-700 dark:text-pink-300",
}

/** In light, small letters in these three colours are just under the 4.5 to 1 they need. For a chip whose words matter. */
export const DARKER_CHIP_LETTERS: Partial<Record<ListingTypeColor, string>> = {
  orange: "text-orange-800",
  amber: "text-amber-800",
  green: "text-green-800",
}

export const LISTING_TYPE_NAME_MAX = 60

/** What a job or a property with no kind is said to have. The same words everywhere: it is a choice, not a missing answer. */
export const NO_KIND = "No kind"

/** One of a site's types, with how many listings have it. */
export type ListingType = {
  id: string
  name: string
  color: ListingTypeColor
  listingCount: number
}

/** The saved colour, or grey for one this app does not know. */
export function readListingTypeColor(value: unknown): ListingTypeColor {
  return LISTING_TYPE_COLORS.find((color) => color === value) ?? "slate"
}
