import * as React from "react"
import { PlusIcon } from "lucide-react"

import {
  CHOICE_CLASS,
  CHOICES_CLASS,
  CHOICES_HEIGHT,
  ChoicesHeading,
  NightsStep,
  PlaceWords,
  TickRow,
} from "@/components/travel/place-choices"
import { takeClickedOpen, useTrip } from "@/components/travel/trip-context"
import { useAddPlaces } from "@/components/travel/use-add-places"
import { useMarkedRow } from "@/components/travel/use-marked-row"
import { Input } from "@/components/ui/input"
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { cityFirst, cityGroups, findPlaces, type TripPlaces, type YourItem } from "@/lib/travel/trip-places"
import { cn } from "@/lib/utils"

/**
 * His places to pick from for a day, the ones on the trip left out: that day's
 * city first, then the trip's others, then the ones with no city. Anywhere
 * else is there only once something is typed (Travel features 11, part 2).
 */
export function placesFor(places: TripPlaces, day: number | null, words: string): YourItem[] {
  const found = findPlaces(places, { q: words })
  return [
    ...cityFirst(found.yours, day === null ? null : places.cities.ofDay[day - 1]),
    ...found.noCity,
    ...(words.trim() ? found.elsewhere : []),
  ]
}

/**
 * Search your Places (Travel features 11, parts 5 and 11): his places by city,
 * and a pick puts one on the day, at the time clicked or the one it gets, and
 * opens it on the right. A hotel asks how many nights first. The keyboard stays
 * in the box: the arrow keys move through the list and Enter picks.
 */
export function SearchPlaces({
  day,
  startTime,
  onBack,
  onAdded,
  onNew,
}: {
  /** Null is Ideas. */
  day: number | null
  /** The time clicked. Without one a place gets a time of its own. */
  startTime?: string
  onBack?: () => void
  onAdded: (id: string) => void
  /** "Add it as a new one", with the words typed, where there is a form for it. */
  onNew?: (words: string) => void
}) {
  const { places, openActivity } = useTrip()
  const { add, busy, hotels, isHotel } = useAddPlaces()
  const [words, setWords] = React.useState("")
  const [mustDo, setMustDo] = React.useState(false)
  const [hotel, setHotel] = React.useState<YourItem | null>(null)
  const box = React.useRef<HTMLInputElement>(null)
  const listed = React.useMemo(() => placesFor(places, day, words), [day, places, words])
  const groups = React.useMemo(() => cityGroups(listed), [listed])
  const rows = useMarkedRow(listed.length)
  const here = day === null ? null : places.cities.ofDay[day - 1]

  // Where there is a mouse the box has the keyboard. On a phone that would cover the list with one.
  React.useEffect(() => {
    if (hotel || window.matchMedia("(hover: none)").matches) return
    const frame = requestAnimationFrame(() => box.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [hotel])

  async function put(item: YourItem, nights?: number) {
    const id = await add([item], { day, startTime, nights, mustDo })
    if (!id) return
    onAdded(id)
    void openActivity(id)
    // The keyboard goes on to the day's next free time, not to the notes.
    takeClickedOpen(id)
  }
  function pick(item: YourItem | undefined) {
    if (!item || busy) return
    if (day !== null && isHotel(item)) setHotel(item)
    else void put(item)
  }

  if (hotel && day !== null) {
    return <NightsStep title={hotel.title} day={day} hotels={hotels} busy={busy} onBack={() => setHotel(null)} onAdd={(nights) => void put(hotel, nights)} />
  }
  return (
    <>
      <ChoicesHeading onBack={onBack}>Search your Places</ChoicesHeading>
      <div className="grid gap-3 p-1 pb-2">
        <Input
          ref={box}
          type="search"
          aria-label="Search your Places"
          placeholder="Search your Places"
          autoComplete="off"
          value={words}
          onChange={(event) => {
            setWords(event.target.value)
            rows.searched(event.target.value)
          }}
          {...rows.boxProps((index) => pick(listed[index]))}
        />
        <TickRow label="Must do" checked={mustDo} onChange={setMustDo} className="px-1.5" />
      </div>
      {listed.length ? (
        <ScrollArea viewportClassName={CHOICES_HEIGHT}>
          <div {...rows.listProps} aria-label="Your Places" aria-busy={busy || undefined}>
            {listed.map((item, index) => {
              const group = groups.find((each) => each.items[0] === item)
              return (
                <div key={`${item.kind}-${item.id}`} role="presentation">
                  {group ? (
                    <p className="px-2.5 pt-2 pb-1 text-xs text-muted-foreground">
                      {group.label ?? "No city yet"}
                      {here && group.label === here.name ? `, where you are on Day ${day}` : ""}
                    </p>
                  ) : null}
                  <div
                    {...rows.rowProps(index)}
                    aria-selected={index === rows.marked}
                    className={cn(CHOICE_CLASS, index === rows.marked && "bg-accent")}
                    onClick={() => pick(item)}
                  >
                    <PlaceWords item={item} />
                  </div>
                </div>
              )
            })}
          </div>
        </ScrollArea>
      ) : (
        <>
          <p role="status" className="px-2.5 py-1.5 text-muted-foreground">
            {words.trim() ? "Nothing in your Places matches" : NOTHING_LEFT}
          </p>
          {onNew ? (
            <button type="button" className={CHOICE_CLASS} onClick={() => onNew(words.trim())}>
              <PlusIcon className="size-4 shrink-0" aria-hidden />
              Add it as a new one
            </button>
          ) : null}
        </>
      )}
    </>
  )
}

const NOTHING_LEFT = "No saved places here that aren't on the trip yet"

/** Search your Places by itself, from a day's + or Ideas' (part 11). */
export function SearchPlacesAt({
  open,
  day,
  onClose,
  children,
}: {
  open: boolean
  day: number | null
  onClose: () => void
  /** What it hangs from. */
  children: React.ReactNode
}) {
  return (
    <Popover open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <PopoverContent align="end" aria-label="Search your Places" className={CHOICES_CLASS}>
        <SearchPlaces day={day} onAdded={onClose} />
      </PopoverContent>
    </Popover>
  )
}
