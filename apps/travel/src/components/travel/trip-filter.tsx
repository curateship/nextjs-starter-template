import * as React from "react"
import { BookmarkPlusIcon } from "lucide-react"

import { FilterPopover } from "@/components/shared/filter-popover"
import { FilterPicks, FilterSelect } from "@/components/travel/filter-picks"
import { useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ScrollArea } from "@/components/ui/scroll-area"
import { DAY_PART_LABEL, DAY_PARTS } from "@/lib/travel/rules"
import {
  filterCount,
  listsDays,
  NO_FILTERS,
  OTHER_TYPES,
  OTHER_TYPES_LABEL,
  pickedIn,
  type TripSearch,
  type TripView,
} from "@/lib/travel/trip-search"
import { FILTER_WEEKDAYS, ROOMY_DAYS_LABEL, weekdaysLabel, WEEKEND_KEYS } from "@/lib/travel/trip-views"

/**
 * Filter in the trip's header (task part 17): by type, several at once since
 * Travel features 9, part 143, and by Done, Part of the day, No place yet,
 * Cost and Must do (More Travel features parts 4 and 11) and Repeats. On the
 * Board and the List it leaves out days too: the empty ones, the ones with
 * under 2 free hours (part 141), and on a dated trip all but some weekdays
 * (part 142).
 */
export function TripFilter({
  search,
  view,
  onSearch,
  onSave,
}: {
  search: TripSearch
  view: TripView
  onSearch: (patch: Partial<TripSearch>) => void
  /** Save as view. False keeps Filter open, when there is nothing to save. */
  onSave: () => boolean
}) {
  const { page } = useTrip()
  const [open, setOpen] = React.useState(false)
  const other = page.types.find((type) => type.builtin === "other")
  const types = [
    ...page.types
      .filter((type) => type.builtin !== "other")
      .map((type) => ({
        value: type.id,
        name: type.name,
        label: (
          <>
            <ActivityTypeIcon type={type} />
            <span className="min-w-0 truncate">{type.name}</span>
          </>
        ),
      })),
    {
      value: OTHER_TYPES,
      name: OTHER_TYPES_LABEL,
      label: (
        <>
          <ActivityTypeIcon type={other} />
          <span className="min-w-0 truncate">{OTHER_TYPES_LABEL}</span>
        </>
      ),
    },
  ]
  // An older view can hold the person's Other type by itself, which has no box of its own now.
  const pickedTypes = pickedIn(search.type).map((id) => (id === other?.id ? OTHER_TYPES : id))
  const weekdays = pickedIn(search.weekdays)
  // All seven is every day, as none is.
  const setWeekdays = (next: readonly string[]) => onSearch({ weekdays: next.length === FILTER_WEEKDAYS.length ? undefined : next.join() || undefined })
  const weekends = WEEKEND_KEYS.every((key) => weekdays.includes(key))
  return (
    <FilterPopover
      count={filterCount(search, view)}
      open={open}
      onOpenChange={setOpen}
      onClear={() => onSearch(NO_FILTERS)}
      save={
        <Button type="button" variant="outline" onClick={() => (onSave() ? setOpen(false) : undefined)}>
          <BookmarkPlusIcon className="size-4" />
          Save as view
        </Button>
      }
    >
      {/* As many rows as a phone's height has room for. */}
      <ScrollArea className="-mx-3" viewportClassName="max-h-[min(32rem,60dvh)]">
        <div className="grid gap-3 px-3 pb-1">
          <FilterPicks
            id="trip-filter-type"
            label="Type"
            anyLabel="All types"
            picked={pickedTypes}
            words={types.filter(({ value }) => pickedTypes.includes(value)).map(({ name }) => name).join(", ")}
            options={types}
            onChange={(next) => onSearch({ type: next.join() || undefined })}
            more={(value) => (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`All but ${types.find((type) => type.value === value)?.name}`}
                className="h-6 shrink-0 px-1.5 text-xs text-muted-foreground opacity-0 group-hover/pick:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
                onClick={() => onSearch({ type: types.map((type) => type.value).filter((each) => each !== value).join() })}
              >
                All but this
              </Button>
            )}
          />
          <FilterSelect
            id="trip-filter-done"
            label="Done"
            value={search.done}
            anyLabel="Done or not"
            options={[
              ["todo", "Not done"],
              ["done", "Done"],
            ]}
            onChange={(done) => onSearch({ done })}
          />
          <FilterSelect
            id="trip-filter-part"
            label="Part of day"
            value={search.part}
            anyLabel="All parts"
            options={DAY_PARTS.map((part) => [part, DAY_PART_LABEL[part]])}
            onChange={(part) => onSearch({ part })}
          />
          <FilterSelect
            id="trip-filter-place"
            label="Place"
            value={search.place}
            anyLabel="All places"
            options={[["none", "No place yet"]]}
            onChange={(place) => onSearch({ place })}
          />
          <FilterSelect
            id="trip-filter-cost"
            label="Cost"
            value={search.cost}
            anyLabel="All costs"
            options={[
              ["yes", "Has a cost"],
              ["no", "No cost"],
            ]}
            onChange={(cost) => onSearch({ cost })}
          />
          <FilterSelect
            id="trip-filter-must"
            label="Must do"
            value={search.must}
            anyLabel="All activities"
            options={[["yes", "Must do only"]]}
            onChange={(must) => onSearch({ must })}
          />
          <FilterSelect
            id="trip-filter-repeats"
            label="Repeats"
            value={search.repeats}
            anyLabel="Show"
            options={[["hide", "Hide"]]}
            onChange={(repeats) => onSearch({ repeats })}
          />
          {listsDays(view) ? (
            <>
              <FilterSelect
                id="trip-filter-empty"
                label="Empty days"
                value={search.empty}
                anyLabel="Show"
                options={[["hide", "Hide"]]}
                onChange={(empty) => onSearch({ empty })}
              />
              <FilterSelect
                id="trip-filter-free"
                label="Free time"
                value={search.free}
                anyLabel="All days"
                options={[["2h", ROOMY_DAYS_LABEL]]}
                onChange={(free) => onSearch({ free })}
              />
              {page.trip.startDate ? (
                <FilterPicks
                  id="trip-filter-weekday"
                  label="Weekday"
                  anyLabel="All days"
                  picked={weekdays}
                  words={weekdaysLabel(search.weekdays ?? "")}
                  options={FILTER_WEEKDAYS.map(({ key, long }) => ({ value: key, label: long }))}
                  onChange={setWeekdays}
                >
                  <label className="mt-1 flex min-h-8 cursor-pointer items-center gap-2 border-t px-2 pt-1 text-sm">
                    <Checkbox
                      checked={weekends}
                      onCheckedChange={(on) =>
                        setWeekdays(FILTER_WEEKDAYS.map(({ key }) => key).filter((key) => (WEEKEND_KEYS.includes(key) ? on === true : weekdays.includes(key))))
                      }
                    />
                    Weekends
                  </label>
                </FilterPicks>
              ) : null}
            </>
          ) : null}
        </div>
      </ScrollArea>
    </FilterPopover>
  )
}
