import * as React from "react"

import { CHOICE_CLASS, PlaceWords } from "@/components/travel/place-choices"
import { placesFor } from "@/components/travel/search-places"
import { useTrip } from "@/components/travel/trip-context"
import type { YourItem } from "@/lib/travel/trip-places"

/** Fewer letters than this find too much to be of help. */
const FEWEST_LETTERS = 2
const MOST = 4

/**
 * A Name box with his places under it whose names have the words typed, that
 * day's city first (Travel features 11, part 6). The arrow keys go from the box
 * to them and back. Enter in the box never picks one: it makes what was typed.
 */
export function NamePlaces({
  words,
  day,
  onPick,
  children,
}: {
  words: string
  day: number | null
  onPick: (item: YourItem) => void
  /** The box itself. */
  children: React.ReactNode
}) {
  const { places } = useTrip()
  const needle = words.trim().toLowerCase()
  const found = React.useMemo(
    () => (needle.length < FEWEST_LETTERS ? [] : placesFor(places, day, needle).filter((item) => item.title.toLowerCase().includes(needle)).slice(0, MOST)),
    [day, needle, places]
  )
  return (
    <div
      className="grid gap-2"
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
        const stops = [...event.currentTarget.querySelectorAll<HTMLElement>("input, [data-place]")]
        const at = stops.indexOf(event.target as HTMLElement)
        const next = stops[at + (event.key === "ArrowDown" ? 1 : -1)]
        if (at === -1 || !next) return
        event.preventDefault()
        next.focus()
      }}
    >
      {children}
      {found.length ? (
        <div role="group" aria-label="In your Places" className="-mx-1 rounded-md bg-muted/50 p-1 text-[13px]">
          <p className="px-2.5 py-1 text-xs text-muted-foreground">In your Places</p>
          {found.map((item) => (
            <button key={`${item.kind}-${item.id}`} type="button" data-place="" className={CHOICE_CLASS} onClick={() => onPick(item)}>
              <PlaceWords item={item} sub={item.city?.name ?? null} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
