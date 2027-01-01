import * as React from "react"
import { XIcon } from "lucide-react"

import type { Choice } from "@/components/shared/choice-list"
import { FadingRow } from "@/components/shared/fading-row"
import { FilterChoice } from "@/components/shared/filter-choice"
import { FilterPopover } from "@/components/shared/filter-popover"
import { Button } from "@/components/ui/button"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** One filter of a list: its choices, and the one picked. */
export type ListFilter = {
  id: string
  label: string
  /** The words for no filter: "All types". */
  all: string
  value: string | undefined
  /** A label that isn't bare words, such as a type in its colour, says them in `text`. */
  options: readonly Choice[]
  onPick: (value: string | undefined) => void
  /** One that isn't picked from a list, such as a record that is searched for: what Filter draws, and the words for what is picked. */
  own?: { box: React.ReactNode; words: string }
}

/** How many records each choice would leave, by filter and choice. One that is missing has none. */
type FilterCounts = Record<string, Record<string, number>>

/** Every filter a list has, said once: the Filter button draws them, and the line over the table says which are on. */
export type ListFilters = {
  filters: ListFilter[]
  /** Takes all of them off, and leaves the tab and the sort. */
  onClear: () => void
  /** Read each time Filter opens and never with the list, for the tab it is on (Tyler's polish pick, 1 Jan 2027). */
  counts?: () => Promise<FilterCounts>
}

const isOn = (filter: ListFilter) => filter.value !== undefined

/** The Filter button and its dropdown, a row for each filter. */
export function ListFilterButton({ filters, onClear, counts }: ListFilters) {
  const [found, setFound] = React.useState<FilterCounts | null>(null)
  const asked = React.useRef(0)
  const read = () => {
    if (!counts) return
    const mine = ++asked.current
    setFound(null)
    // Without the numbers the choices still work, so a count that fails says nothing.
    counts().then(
      (next) => (mine === asked.current ? setFound(next) : undefined),
      () => undefined
    )
  }
  return (
    <FilterPopover
      contentClassName="w-60"
      count={filters.filter(isOn).length}
      onClear={() => {
        onClear()
        read()
      }}
      onOpenChange={(open) => (open ? read() : undefined)}
      save={null}
    >
      {filters.map(({ own, ...filter }) =>
        own ? (
          <div key={filter.id} className="grid gap-2">
            <span className="text-sm font-medium">{filter.label}</span>
            {own.box}
          </div>
        ) : (
          <FilterChoice key={filter.id} {...filter} counts={found?.[filter.id]} />
        )
      )}
    </FilterPopover>
  )
}

/**
 * The filters that are on, in a line over the table, each with an × that takes
 * it off (Tyler's polish pick, 1 Jan 2027: "See what's filtered"). Nothing
 * while none is. On a phone it slides sideways.
 */
export function ListFilterLine({ filters, onClear }: ListFilters) {
  const on = filters.filter(isOn)
  if (!on.length) return null
  return (
    <FadingRow className="shrink-0 border-b">
      <ul aria-label="Filters that are on" className="flex w-max items-center gap-1.5 px-4 py-1.5">
        {on.map((filter) => {
          const picked = filter.options.find((option) => option.value === filter.value)
          const words = filter.own?.words ?? (picked ? (picked.text ?? String(picked.label)) : "No longer there")
          return (
            <li key={filter.id} className="flex h-7 items-center gap-1 rounded-md bg-muted pr-0.5 pl-2 text-xs whitespace-nowrap">
              <span className="text-muted-foreground">{filter.label}:</span>
              <span className="max-w-48 truncate">{words}</span>
              <button
                type="button"
                aria-label={`Take off ${filter.label}: ${words}`}
                className={cn("grid size-6 cursor-pointer place-items-center rounded-sm text-muted-foreground hover:bg-foreground/8 hover:text-foreground", focusRing)}
                onClick={() => filter.onPick(undefined)}
              >
                <XIcon aria-hidden className="size-3.5" />
              </button>
            </li>
          )
        })}
        {on.length > 1 ? (
          <li>
            <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={onClear}>
              Clear all
            </Button>
          </li>
        ) : null}
      </ul>
    </FadingRow>
  )
}
