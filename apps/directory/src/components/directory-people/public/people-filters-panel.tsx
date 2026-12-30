import * as React from "react"

import { ChipBlock, fieldBlocks } from "@/components/directory/public/directory-filters-panel"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { LineMenuTrigger } from "@/components/directory/public/line-tabs"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { PeopleChoice, PeopleFilterChoices } from "@/lib/api/directory-people/public"
import { readDirectoryFieldFilters, toggleDirectoryFieldFilter } from "@/lib/directory/field-filters"
import { peopleFilterCount, withoutPeopleFilters, type PeoplePageSearch } from "@/lib/directory-people/people-page"
import { cn } from "@/lib/utils"

/** A city can have a hundred neighbourhoods. The rest wait behind "More…". */
const CHOICES_BEFORE_MORE = 8

/**
 * One "Filters" button on the People page (task people/01, Part 25): role,
 * neighbourhood, and the site's own fields ticked "Use as a filter". It is
 * the directory's own panel, and every chip changes the page and the address
 * straight away. Each choice says how many people it would show.
 */
export function PeopleFiltersPanel({
  search,
  choices,
  onChange,
}: {
  search: PeoplePageSearch
  choices: PeopleFilterChoices
  /** Writes part of the address. The page number always starts again. */
  onChange: (patch: Partial<PeoplePageSearch>) => void
}) {
  const [open, setOpen] = React.useState(false)
  const active = peopleFilterCount(search)
  const ticked = readDirectoryFieldFilters(search.filter)
  // Nothing to pick, and nothing on: a button that opens an empty box helps nobody.
  if (!active && !choices.roles.length && !choices.areas.length && !choices.fields.length) return null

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
            {choices.roles.length ? (
              <OneOf
                heading="Role"
                options={choices.roles}
                value={search.role}
                // Another role has other fields, so the ones ticked for this one go with it.
                onChange={(role) => onChange({ role, filter: undefined })}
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
            onClick={() => onChange(withoutPeopleFilters(search))}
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

/** Chips of which one at most is on, each with its number. "Any" is the absence of the filter. City tracker's panel uses it too. */
export function OneOf({
  heading,
  options,
  value,
  onChange,
}: {
  heading: string
  options: PeopleChoice[]
  value: string | undefined
  onChange: (value: string | undefined) => void
}) {
  const id = React.useId()
  const [expanded, setExpanded] = React.useState(false)
  const folds = options.length > CHOICES_BEFORE_MORE + 1
  const shown =
    folds && !expanded ? options.filter((option, index) => index < CHOICES_BEFORE_MORE || option.slug === value) : options
  return (
    <section className="flex flex-col gap-2.5">
      <h3 id={id} className="text-sm font-semibold">
        {heading}
      </h3>
      <div role="radiogroup" aria-labelledby={id} className="flex flex-wrap gap-2">
        <button
          type="button"
          role="radio"
          aria-checked={value === undefined}
          onClick={() => onChange(undefined)}
          className={filterChipClass(value === undefined)}
        >
          Any
        </button>
        {shown.map((option) => (
          <button
            key={option.slug}
            type="button"
            role="radio"
            aria-checked={option.slug === value}
            onClick={() => onChange(option.slug)}
            className={filterChipClass(option.slug === value)}
          >
            {option.name}
            <span className="ml-1 tabular-nums">({option.count})</span>
          </button>
        ))}
        {folds ? (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((shown) => !shown)}
            className={cn(filterChipClass(false), "text-muted-foreground")}
          >
            {expanded ? "Fewer" : "More…"}
          </button>
        ) : null}
      </div>
    </section>
  )
}
