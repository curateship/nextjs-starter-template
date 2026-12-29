import { PropertyChip } from "@/components/directory/property-rows"
import { LISTING_TYPE_COLOR_CHIPS, type ListingType } from "@/lib/directory/listing-types"

/** A listing type's name on a light wash of its colour, wherever a type is named. */
export function ListingTypeChip({ type, small }: { type: Pick<ListingType, "name" | "color">; small?: boolean }) {
  return (
    <PropertyChip small={small} className={LISTING_TYPE_COLOR_CHIPS[type.color]}>
      <span className="truncate">{type.name || "Untitled type"}</span>
    </PropertyChip>
  )
}
