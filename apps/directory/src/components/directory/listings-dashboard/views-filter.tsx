import type { ListFilter } from "@/components/shared/list-filters"
import { LISTING_VIEW_RANGE_LABELS, LISTING_VIEW_RANGES, type ListingViewRange, readListingViewRange } from "@/lib/directory/listing-sort"

/** The Views column's heading, which says the days they are counted over. */
export function viewsHeading(days: ListingViewRange): string {
  return days === "all" ? "Views" : days === 365 ? "Views this year" : `${days}-day views`
}

type Days = Exclude<ListingViewRange, "all">

/** Filter's "Views counted over", the same on every list that shows views. */
export function viewsFilter(id: string, days: Days | undefined, onPick: (days: Days | undefined) => void): ListFilter {
  return {
    id,
    label: "Views counted over",
    all: LISTING_VIEW_RANGE_LABELS.all,
    value: days === undefined ? undefined : String(days),
    options: LISTING_VIEW_RANGES.filter((range) => range !== "all").map((range) => ({ value: String(range), label: LISTING_VIEW_RANGE_LABELS[range] })),
    onPick: (value) => {
      const next = readListingViewRange(value ?? "all")
      onPick(next === "all" ? undefined : next)
    },
  }
}
