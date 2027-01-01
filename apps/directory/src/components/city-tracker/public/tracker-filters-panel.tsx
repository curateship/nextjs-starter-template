import * as React from "react"

import { OneOf } from "@/components/directory-people/public/people-filters-panel"
import { ChipBlock, fieldBlocks } from "@/components/directory/public/directory-filters-panel"
import { LineMenuTrigger } from "@/components/directory/public/line-tabs"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { TrackerFilterChoices } from "@/lib/api/city-tracker/public"
import {
  TRACKER_GROUP_LABELS,
  trackerFilterCount,
  withoutTrackerFilters,
  type TrackerPageSearch,
} from "@/lib/city-tracker/city-tracker-page"
import { readTrackerStatus } from "@/lib/city-tracker/tracker-fields"
import { readDirectoryFieldFilters, toggleDirectoryFieldFilter } from "@/lib/directory/field-filters"

/**
 * One "Filters" button on the City tracker page (task city-tracker/01, Part
 * 35): status, kind, neighbourhood, and the site's own fields ticked "Use as a
 * filter". It is the People page's panel, and every chip changes the page and
 * the address straight away. Each choice says how many places it would show.
 */
export function TrackerFiltersPanel({
  search,
  choices,
  onChange,
}: {
  search: TrackerPageSearch
  choices: TrackerFilterChoices
  /** Writes part of the address. The page number always starts again. */
  onChange: (patch: Partial<TrackerPageSearch>) => void
}) {
  const [open, setOpen] = React.useState(false)
  const active = trackerFilterCount(search)
  const ticked = readDirectoryFieldFilters(search.filter)
  // Nothing to pick, and nothing on: a button that opens an empty box helps nobody.
  if (!active && !Object.values(choices).some((some) => some.length)) return null

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <LineMenuTrigger on={active > 0}>
          Filters
          {active ? <span className="text-muted-foreground tabular-nums">({active})</span> : null}
        </LineMenuTrigger>
      </PopoverTrigger>
      {/* Kept 16px inside the window, and never taller than the room it has. */}
      <PopoverContent align="end" collisionPadding={16} className="w-[min(32rem,calc(100vw-2rem))] gap-0 p-0">
        <ScrollArea viewportClassName="max-h-[min(32rem,calc(var(--radix-popover-content-available-height)-4.5rem))]">
          <div className="flex flex-col gap-5 p-5">
            {choices.statuses.length ? (
              <OneOf
                heading="Status"
                options={choices.statuses.map(({ status, count }) => ({ slug: status, name: TRACKER_GROUP_LABELS[status], count }))}
                value={search.status}
                // "Being built now" is a narrower Under construction, so picking a status takes it off.
                onChange={(status) => onChange({ status: readTrackerStatus(status) ?? undefined, built: undefined })}
              />
            ) : null}
            {choices.kinds.length ? (
              <OneOf
                heading="Type"
                options={choices.kinds}
                value={search.kind}
                // Another kind has other fields, so the ones ticked for this one go with it.
                onChange={(kind) => onChange({ kind, filter: undefined })}
              />
            ) : null}
            {choices.areas.length ? (
              <OneOf heading="Neighbourhood" options={choices.areas} value={search.area} onChange={(area) => onChange({ area })} />
            ) : null}
            {fieldBlocks(choices.fields).map((block) => (
              <ChipBlock
                key={block.key}
                heading={block.heading}
                options={block.options}
                selected={ticked}
                onToggle={(token) => onChange({ filter: toggleDirectoryFieldFilter(search.filter, token) })}
                counted
              />
            ))}
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => onChange(withoutTrackerFilters(search))}
          >
            Clear all
          </Button>
          <Button type="button" onClick={() => setOpen(false)}>
            Show results
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
