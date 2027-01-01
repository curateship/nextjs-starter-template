import { FilterRow } from "@/components/admin-dashboard/list-parts"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { LISTING_VIEW_RANGE_LABELS, LISTING_VIEW_RANGES, type ListingViewRange, readListingViewRange } from "@/lib/directory/listing-sort"

/** The Views column's heading, which says the days they are counted over. */
export function viewsHeading(days: ListingViewRange): string {
  return days === "all" ? "Views" : days === 365 ? "Views this year" : `${days}-day views`
}

/** Filter's "Views counted over", the same on every list that shows views. */
export function ViewsFilter({
  id,
  days,
  onPick,
}: {
  id: string
  days: Exclude<ListingViewRange, "all"> | undefined
  onPick: (days: Exclude<ListingViewRange, "all"> | undefined) => void
}) {
  return (
    <FilterRow id={id} label="Views counted over">
      <Select
        value={String(days ?? "all")}
        onValueChange={(value) => {
          const next = readListingViewRange(value)
          onPick(next === "all" ? undefined : next)
        }}
      >
        <SelectTrigger id={id} className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LISTING_VIEW_RANGES.map((range) => (
            <SelectItem key={range} value={String(range)}>
              {LISTING_VIEW_RANGE_LABELS[range]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FilterRow>
  )
}
