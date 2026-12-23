import type { ListingTypeColor } from "@/lib/directory/listing-types"

/**
 * A kind of property, such as House or Condo (task real-estate/01, Part 1).
 * Each site keeps its own on the Kinds row of the Real estate dashboard, as
 * job kinds and listing Types are. The colours are the listing types' nine.
 */
export const REAL_ESTATE_KIND_NAME_MAX = 60

/** A kind as a property carries it: its name and its colour. */
export type RealEstateKindChip = { id: string; name: string; color: ListingTypeColor }

/** One of a site's kinds, with how many properties have it, whatever their status. */
export type RealEstateKind = {
  id: string
  name: string
  color: ListingTypeColor
  propertyCount: number
}
