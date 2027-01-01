import * as React from "react"
import { CheckIcon, SearchIcon } from "lucide-react"

import { useMarkedRow } from "@/components/travel/use-marked-row"
import { ScrollArea } from "@/components/ui/scroll-area"
import { focusRingInset } from "@/lib/layout/focus-ring"
import { plainText } from "@/lib/travel/countries"
import { tickedRowRef } from "@/lib/travel/ticked-row"
import { cn } from "@/lib/utils"

type FindRow = { value: string; label: string; /** In grey at the right. */ end?: string | null }

const showTicked = tickedRowRef('[data-slot="scroll-area-viewport"]')

/**
 * A search box over a long list to pick one from, such as time zones and
 * currencies. Enter takes the marked match, the first until the arrow keys
 * move it, and the list opens on the ticked row (Travel polish 4, part 23).
 */
export function FindChoices({
  rows,
  value,
  noun,
  onPick,
  find = (needle) => rows.filter((row) => plainText(row.label).includes(needle)),
}: {
  rows: readonly FindRow[]
  value: string
  noun: { one: string; many: string }
  onPick: (value: string) => void
  /** The matches for what is typed, in plain small letters. Left out, the rows whose words hold it. */
  find?: (needle: string) => readonly FindRow[]
}) {
  const [search, setSearch] = React.useState("")
  const needle = plainText(search)
  const shown = needle ? find(needle) : rows
  const { marked, searched, boxProps, listProps, rowProps } = useMarkedRow(
    shown.length,
    Math.max(0, rows.findIndex((row) => row.value === value))
  )
  const label = `Search ${noun.many}`
  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b px-3">
        <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={search}
          autoFocus
          onChange={(event) => {
            setSearch(event.target.value)
            searched(event.target.value)
          }}
          {...boxProps((index) => onPick(shown[index].value))}
          placeholder={label}
          aria-label={label}
          className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>
      {shown.length === 0 ? (
        <p className="px-3 py-6 text-center text-sm break-words text-muted-foreground">
          No {noun.many} match &ldquo;{search.trim()}&rdquo;.
        </p>
      ) : (
        // The height goes on the scrolling box itself, or the list spills past the dropdown (Tyler, 4 Nov 2026).
        <ScrollArea className="min-h-0" viewportClassName="max-h-60">
          <div {...listProps} aria-label={noun.many} className="grid gap-0.5 p-1">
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
                  {/* The longest names wrap rather than lose their end. */}
                  <span className="min-w-0 flex-1 break-words">{row.label}</span>
                  {on ? <CheckIcon className="size-4 shrink-0 text-muted-foreground" /> : null}
                  {row.end ? <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{row.end}</span> : null}
                </button>
              )
            })}
          </div>
        </ScrollArea>
      )}
    </>
  )
}
