import * as React from "react"
import { CheckIcon, SearchIcon } from "lucide-react"

import { useMarkedRow } from "@/components/travel/use-marked-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { formatTime } from "@/lib/travel/board"
import { plainText } from "@/lib/travel/countries"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { countriesByZone } from "@/lib/travel/zone-countries"
import { cn } from "@/lib/utils"

type ZoneRow = { value: string; label: string }

const zoneLabel = (zone: string) => zone.replaceAll("_", " ")

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"

/**
 * The zones a picker lists: `pinned` first, then a saved zone the browser
 * doesn't know, then the browser's own, then every zone it knows.
 */
export function useZoneRows(value: string, pinned: ZoneRow[] = []) {
  return React.useMemo(() => {
    const all = typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : ["UTC"]
    const first = [browserTimeZone()]
    const pinnedValues = new Set(pinned.map((row) => row.value))
    const saved = pinnedValues.has(value) || all.includes(value) ? [] : [value]
    const zones = [...new Set([...saved, ...first, ...all])]
    return [...pinned, ...zones.map((zone) => ({ value: zone, label: zoneLabel(zone) }))]
  }, [pinned, value])
}

/** The time there now, such as "9:05 PM". A row that names no zone, "Where I am", is this computer's. */
function timeIn(zone: string, now: Date) {
  try {
    return formatTime(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone || undefined }).format(now))
  } catch {
    // A saved zone this browser doesn't know has no time to show.
    return null
  }
}

const showTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * The search box and the list of zones, each with its time now on the right, for a row
 * that opens straight onto them (the trip ⋮'s Time zone, as Project's
 * `ZoneChoices`). Enter takes the marked match, the first until the arrow keys
 * move it, so "tor" then Enter is Toronto. A country finds its zones, after the
 * zones with the words in their own name (Travel polish 8, part 27). The list
 * opens on the ticked zone (Travel polish 4, part 23).
 */
export function ZoneChoices({ rows, value, onPick }: { rows: ZoneRow[]; value: string; onPick: (zone: string) => void }) {
  const [search, setSearch] = React.useState("")
  // Over 400 of them, so they are worked out once as the list opens, never while typing (Travel polish 3, part 29).
  const [times] = React.useState(() => {
    const now = new Date()
    return new Map(rows.map((row) => [row.value, timeIn(row.value, now)]))
  })
  // Worked out once, on the first letter, for the same reason.
  const [countries, setCountries] = React.useState<ReadonlyMap<string, string> | null>(null)
  const needle = plainText(search).replaceAll("_", " ")
  const named = rows.filter((row) => row.label.toLowerCase().includes(needle))
  const shown = needle
    ? [...named, ...rows.filter((row) => !named.includes(row) && plainText(countries?.get(row.value) ?? "").includes(needle))]
    : rows
  const { marked, searched, boxProps, listProps, rowProps } = useMarkedRow(
    shown.length,
    Math.max(0, rows.findIndex((row) => row.value === value))
  )
  return (
    <>
      <div className="flex items-center gap-2 border-b px-3">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={search}
          autoFocus
          onChange={(event) => {
            setSearch(event.target.value)
            searched(event.target.value)
            if (!countries) setCountries(countriesByZone(rows.map((row) => row.value)))
          }}
          {...boxProps((index) => onPick(shown[index].value))}
          placeholder="Search time zones"
          aria-label="Search time zones"
          className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      {shown.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">No time zone matches.</p>
      ) : (
        // The height goes on the scrolling box itself, or the list spills past the dropdown (Tyler, 4 Nov 2026).
        <ScrollArea className="min-h-0" viewportClassName="max-h-60">
          <div {...listProps} aria-label="Time zones" className="grid gap-0.5 p-1">
            {shown.map((row, index) => {
              const on = row.value === value
              return (
                <button
                  key={row.value}
                  type="button"
                  {...rowProps(index)}
                  aria-selected={on}
                  ref={on ? showTicked : undefined}
                  onClick={() => onPick(row.value)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                    index === marked && "bg-accent text-accent-foreground",
                    focusRingInset
                  )}
                >
                  {/* The two longest names wrap rather than lose their end to the time. */}
                  <span className="min-w-0 flex-1 break-words">{row.label}</span>
                  {on ? <CheckIcon className="size-4 shrink-0 text-muted-foreground" /> : null}
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{times.get(row.value)}</span>
                </button>
              )
            })}
          </div>
        </ScrollArea>
      )}
    </>
  )
}
