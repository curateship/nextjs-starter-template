import * as React from "react"
import { CheckIcon, PlusIcon, SearchIcon } from "lucide-react"

import { ScrollArea } from "@/components/ui/scroll-area"
import { dropdownRow } from "@/lib/layout/dropdown-look"
import { cn } from "@/lib/utils"

export type Choice<Value extends string = string> = {
  value: Value
  label: React.ReactNode
  /** What a search looks in, where the label isn't bare words. */
  text?: string
  /** How far under its parent it sits, for a tree such as the categories. */
  depth?: number
  /** How many records have it, after its name. */
  count?: number
}

/** A way to add what isn't in the list yet, such as a type. */
export type MakeChoice = {
  /** "type": the row reads `New type "Bakery"`. */
  noun: string
  onMake: (name: string) => void
}

/** A choice's name, and how many have it. */
export function ChoiceWords({ label, count }: Pick<Choice, "label" | "count">) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="min-w-0 truncate">{label}</span>
      {count === undefined ? null : <span className="text-xs text-muted-foreground tabular-nums">{count.toLocaleString()}</span>}
    </span>
  )
}

/** From this many choices a list has a search box, everywhere (Tyler's polish picks, 1 Jan 2027). */
const SEARCH_FROM = 12

export const needsSearch = (options: readonly Choice[], make?: MakeChoice) => options.length >= SEARCH_FROM || Boolean(make)

const wordsOf = (option: Choice) => option.text ?? (typeof option.label === "string" ? option.label : "")

/**
 * A long list with a search box over it, in any dropdown: a cell, a line of
 * Details, Filter, Select and a ⋮. The keyboard starts in the box, up and down
 * go through the matches, and Enter picks the first. A tree shows its depth by
 * indent, and a search answers with the matches alone.
 *
 * With `make`, words that match nothing can be made into a new one. It is never
 * offered beside a match, so a slip of the finger doesn't make a second
 * "Restaurant".
 */
export function ChoiceList({
  label,
  options,
  selected,
  onPick,
  searchLabel = "Search",
  noMatch = "Nothing matches.",
  empty,
  make,
}: {
  /** What is being chosen, to a screen reader. */
  label: string
  options: readonly Choice[]
  selected?: string
  onPick: (value: string) => void
  searchLabel?: string
  noMatch?: string
  /** Said while there is nothing to choose yet. */
  empty?: string
  make?: MakeChoice
}) {
  const [search, setSearch] = React.useState("")
  const [at, setAt] = React.useState(0)
  const listId = React.useId()
  const listRef = React.useRef<HTMLDivElement>(null)
  const needle = search.trim().toLowerCase()
  const shown = needle ? options.filter((option) => wordsOf(option).toLowerCase().includes(needle)) : options
  const makes = make && needle && !shown.length ? make : null
  const last = makes ? 0 : shown.length - 1

  const move = (to: number) => {
    const next = Math.max(0, Math.min(last, to))
    setAt(next)
    listRef.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" })
  }
  const choose = () => {
    if (makes) return makes.onMake(search.trim())
    const option = shown[at]
    if (option) onPick(option.value)
  }
  const row = (index: number) =>
    cn(dropdownRow, "justify-between hover:bg-transparent", index === at && "bg-accent text-accent-foreground hover:bg-accent")

  return (
    <div className="grid grid-cols-[minmax(0,1fr)]">
      <div className="flex items-center gap-2 border-b px-2.5">
        <SearchIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <input
          value={search}
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={last >= 0 ? `${listId}-${at}` : undefined}
          aria-label={searchLabel}
          placeholder={searchLabel}
          maxLength={120}
          className="h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          onChange={(event) => {
            setSearch(event.target.value)
            setAt(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0
            if (step) move(at + step)
            else if (event.key === "Enter") {
              // An Enter still held down from opening this picks nothing.
              if (!event.repeat) choose()
            } else return
            event.preventDefault()
            event.stopPropagation()
          }}
        />
      </div>
      {shown.length || makes ? (
        // The height goes on the scrolling box itself, never its root, or the list spills past the dropdown.
        <ScrollArea className="min-h-0" viewportClassName="max-h-[min(50vh,20rem)]">
          <div ref={listRef} id={listId} role="listbox" aria-label={label} className="p-1">
            {makes ? (
              <div id={`${listId}-0`} role="option" aria-selected={false} className={row(0)} onClick={choose}>
                <PlusIcon aria-hidden className="size-4 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  New {makes.noun} "{search.trim()}"
                </span>
              </div>
            ) : (
              shown.map((option, index) => (
                <div
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={option.value === selected}
                  className={row(index)}
                  style={needle || !option.depth ? undefined : { paddingLeft: `${0.375 + option.depth}rem` }}
                  onPointerMove={() => setAt(index)}
                  onClick={() => onPick(option.value)}
                >
                  <ChoiceWords {...option} />
                  {option.value === selected ? <CheckIcon className="size-4" aria-label="Picked" /> : null}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      ) : (
        <p className="px-3 py-4 text-sm text-muted-foreground">{options.length ? noMatch : (empty ?? noMatch)}</p>
      )}
    </div>
  )
}
