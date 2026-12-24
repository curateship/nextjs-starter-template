import * as React from "react"

import { ChipBlock, fieldBlocks } from "@/components/directory/public/directory-filters-panel"
import { filterChipClass } from "@/components/directory/public/filter-chip"
import { LineMenuTrigger } from "@/components/directory/public/line-tabs"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { RealEstateFilterChoices } from "@/lib/api/real-estate/public"
import { readDirectoryFieldFilters, toggleDirectoryFieldFilter } from "@/lib/directory/field-filters"
import { dayForPicker, dayFromPicker } from "@/lib/events/picker-day"
import type { Deal } from "@/lib/real-estate/real-estate-fields"
import {
  BATHS_FILTERS,
  BEDS_FILTERS,
  bedsFilterLabel,
  readTypedDollars,
  realEstateFilterCount,
  withoutPanelFilters,
  type RealEstatePageSearch,
} from "@/lib/real-estate/real-estate-page"

/**
 * One "Filters" button on the Real estate page, opening every filter at once
 * (task real-estate/01, Part 15). It is the directory's own panel: a heading
 * per kind of filter and chips under each, with Clear all and Show results at
 * the foot.
 *
 * Every chip changes the page straight away, and the address with it. A typed
 * price waits until its box is left or Enter is pressed, so the page is not
 * read again on every digit.
 */
export function RealEstateFiltersPanel({
  deal,
  search,
  choices,
  fixedArea,
  onChange,
}: {
  deal: Deal
  search: RealEstatePageSearch
  choices: RealEstateFilterChoices
  /** On a neighbourhood's own page the neighbourhood is the page, so it is not offered as a filter. */
  fixedArea: boolean
  /** Writes part of the address. The page number always starts again. */
  onChange: (patch: Partial<RealEstatePageSearch>) => void
}) {
  const [open, setOpen] = React.useState(false)
  const rent = deal === "rent"
  const active = realEstateFilterCount(search) - (fixedArea && search.area ? 1 : 0)
  const tickedFields = readDirectoryFieldFilters(search.filter)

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
            <section className="flex flex-col gap-2.5" aria-label={rent ? "Rent" : "Price"}>
              <h3 className="text-sm font-semibold">{rent ? "Rent for a month" : "Price"}</h3>
              <div className="flex items-center gap-2">
                <DollarsBox
                  // A new address, from Back or Clear all, puts the box back in step.
                  key={`min-${search.min ?? ""}`}
                  label={rent ? "Lowest rent" : "Lowest price"}
                  placeholder="From"
                  value={search.min}
                  onCommit={(min) => onChange({ min })}
                />
                <span aria-hidden="true" className="text-sm text-muted-foreground">
                  to
                </span>
                <DollarsBox
                  key={`max-${search.max ?? ""}`}
                  label={rent ? "Highest rent" : "Highest price"}
                  placeholder="To"
                  value={search.max}
                  onCommit={(max) => onChange({ max })}
                />
              </div>
            </section>

            <OneOf
              heading="Bedrooms"
              options={BEDS_FILTERS.map((beds) => ({ value: beds, label: bedsFilterLabel(beds) }))}
              value={search.beds}
              onChange={(beds) => onChange({ beds })}
            />
            <OneOf
              heading="Bathrooms"
              options={BATHS_FILTERS.map((baths) => ({ value: baths, label: `${baths}+` }))}
              value={search.baths}
              onChange={(baths) => onChange({ baths })}
            />

            {choices.kinds.length ? (
              <OneOf
                heading="Kind"
                options={choices.kinds.map((kind) => ({ value: kind.id, label: kind.name }))}
                value={search.kind}
                onChange={(kind) => onChange({ kind })}
              />
            ) : null}

            {choices.neighbourhoods.length && !fixedArea ? (
              <OneOf
                heading="Neighbourhood"
                options={choices.neighbourhoods.map((area) => ({ value: area.slug, label: area.name }))}
                value={search.area}
                onChange={(area) => onChange({ area })}
              />
            ) : null}

            {rent ? (
              <>
                <section className="flex flex-col gap-2.5" aria-label="Free by">
                  <h3 id="real-estate-filter-free" className="text-sm font-semibold">
                    Free by
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <DatePicker
                      id="real-estate-filter-free-day"
                      value={dayForPicker(search.free ?? "")}
                      placeholder="Any day"
                      onChange={(day) => onChange({ free: dayFromPicker(day) || undefined })}
                    />
                    {/* Said beside the box, because "free by March" could as well keep the ones nobody dated. */}
                    <p className="text-xs text-muted-foreground">Leaves out rentals with no day given.</p>
                  </div>
                </section>
                <section className="flex flex-col gap-2.5" aria-label="The rental">
                  <h3 className="text-sm font-semibold">The rental</h3>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={search.furnished === "yes"}
                      onClick={() => onChange({ furnished: search.furnished ? undefined : "yes" })}
                      className={filterChipClass(search.furnished === "yes")}
                    >
                      Furnished
                    </button>
                    <button
                      type="button"
                      aria-pressed={search.pets === "yes"}
                      onClick={() => onChange({ pets: search.pets ? undefined : "yes" })}
                      className={filterChipClass(search.pets === "yes")}
                    >
                      Pets allowed
                    </button>
                  </div>
                </section>
              </>
            ) : null}

            {fieldBlocks(choices.fields).map((block) => (
              <ChipBlock
                key={block.key}
                heading={block.heading}
                options={block.options}
                selected={tickedFields}
                onToggle={(token) => onChange({ filter: toggleDirectoryFieldFilter(search.filter, token) })}
                counted={block.counted}
              />
            ))}
          </div>
        </ScrollArea>
        <div className="flex items-center justify-between gap-2 border-t px-5 py-4">
          <Button
            type="button"
            variant="ghost"
            className="text-muted-foreground"
            onClick={() => {
              const cleared = withoutPanelFilters(search)
              onChange({ ...cleared, area: fixedArea ? search.area : undefined })
            }}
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

/**
 * Chips of which one at most is on. "Any" is the absence of the filter, and a
 * screen reader is told exactly one of the row is true.
 */
function OneOf<Value extends string | number>({
  heading,
  options,
  value,
  onChange,
}: {
  heading: string
  options: { value: Value; label: string }[]
  value: Value | undefined
  onChange: (value: Value | undefined) => void
}) {
  const id = React.useId()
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
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
            className={filterChipClass(option.value === value)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </section>
  )
}

/** A price in dollars, "900k" and "1.2m" included. It is handed over when the box is left or Enter is pressed. */
function DollarsBox({
  label,
  placeholder,
  value,
  onCommit,
}: {
  label: string
  placeholder: string
  value: number | undefined
  onCommit: (value: number | undefined) => void
}) {
  const shown = value === undefined ? "" : String(value)
  const [text, setText] = React.useState(shown)
  const commit = () => {
    const read = readTypedDollars(text)
    // What could not be read is put back to what the page is filtered by.
    if (read === null && text.trim()) return setText(shown)
    const next = read ?? undefined
    if (next !== value) onCommit(next)
    setText(next === undefined ? "" : String(next))
  }
  return (
    <div className="relative min-w-0 flex-1">
      <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
        $
      </span>
      <Input
        // Letters too, so a phone's keyboard can type "900k".
        inputMode="text"
        autoCapitalize="none"
        aria-label={label}
        placeholder={placeholder}
        maxLength={16}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit()
        }}
        className="pl-6"
      />
    </div>
  )
}
