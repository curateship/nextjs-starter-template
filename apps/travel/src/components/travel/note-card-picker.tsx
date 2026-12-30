import * as React from "react"

import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { boardColumns, dayOfColumn, formatWhen } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { scrollBoxTo } from "@/lib/travel/landing"
import { eachRepeat, repeatsOf, type DrawnCard } from "@/lib/travel/repeat-cards"
import { MAP_BLOCK_MAX_CARDS } from "@/lib/travel/note-blocks"
import { showErrorToast } from "@/lib/toast/error-toast"

const showAtTop = (section: HTMLElement | null) =>
  scrollBoxTo(section?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null, section)

const PICK_ROW =
  "flex min-w-0 items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"

function hasPosition(activity: DrawnCard) {
  return typeof activity.place?.lat === "number" && typeof activity.place?.lng === "number"
}

/**
 * Picks the trip's own cards for a note's "/" block: one card for Place
 * (Travel features 3, part 2), any number for Map (part 4; Tyler: "Pick
 * cards"). Cards are listed day by day as the board shows them, Ideas last,
 * and a search narrows them by name. A Map can only take cards that have a
 * place on the map. While the trip is on, the list opens at today, or at the
 * next day with cards (Travel polish 8, part 15), and a Map whose ticks changed
 * asks before it closes (part 25). Repeats are listed once, before Ideas
 * (Travel features 9, stage 2). Place lists his saved places that aren't on the
 * trip after them, under "Your Places", the trip's cities first (Travel
 * features 11, part 36).
 */
export function NoteCardPicker({
  open,
  mode,
  picked: startPicked = [],
  onClose,
  onPick,
}: {
  open: boolean
  mode: "place" | "map"
  /** The cards already on the map, when changing a Map block. */
  picked?: string[]
  onClose: () => void
  /** The cards picked, or with `saved` the one saved place. */
  onPick: (ids: string[], saved?: boolean) => void
}) {
  const dayLabel = useDayLabel()
  const { page, typesById, places, yours: held } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const [query, setQuery] = React.useState("")
  const [searched, setSearched] = React.useState(false)
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set(startPicked))
  const [wasOpen, setWasOpen] = React.useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setQuery("")
      setSearched(false)
      setPicked(new Set(startPicked))
    }
  }

  const words = query.trim().toLowerCase()
  const columns = [...boardColumns(trip.days, page.activities).entries()]
  // Ideas sits first on the board; here the days come first and Ideas last.
  const inOrder = [
    ...columns.slice(1).map(([key, cards]) => ({ day: dayOfColumn(key), label: dayLabel(dayOfColumn(key)!, trip.startDate, today), cards })),
    { day: null, label: "Repeats", cards: eachRepeat(page) },
    { day: null, label: "Ideas", cards: columns[0][1] },
  ]
  const groups = inOrder
    .map(({ cards, ...group }: { day: number | null; label: string; cards: DrawnCard[] }) => ({
      ...group,
      cards: cards.filter((card) => !words || card.title.toLowerCase().includes(words) || card.place?.name.toLowerCase().includes(words)),
    }))
    .filter((group) => group.cards.length)
  const saved =
    mode === "map"
      ? []
      : [...places.yours, ...places.noCity, ...places.elsewhere].filter(
          (item) => item.kind === "saved" && [item.title, item.place?.name, item.city?.name].some((name) => !words || name?.toLowerCase().includes(words))
        )
  const nothing = mode === "map" ? "No card matches that search." : "Nothing matches that search."
  // Once something is searched for, the list stays where the person has it.
  const opensAt =
    today === null || searched ? undefined : groups.find((group) => group.day !== null && group.day >= today)?.day
  const changing = startPicked.length > 0
  // A click on Link a card picks, so only a Map has ticks to lose.
  const ticksChanged = mode === "map" && (picked.size !== startPicked.length || startPicked.some((id) => !picked.has(id)))

  function toggle(card: DrawnCard) {
    setPicked((was) => {
      const next = new Set(was)
      if (next.has(card.id)) next.delete(card.id)
      else if (next.size >= MAP_BLOCK_MAX_CARDS) {
        showErrorToast(`A map holds up to ${MAP_BLOCK_MAX_CARDS} cards.`)
        return was
      } else next.add(card.id)
      return next
    })
  }

  return (
    <FormDialog open={open} dirty={ticksChanged} onClose={onClose}>
      {(requestClose) => (
        <DialogContent variant="admin" className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{mode === "place" ? "Link a place" : changing ? "Cards on the map" : "Add a map"}</DialogTitle>
            <DialogDescription>
              {mode === "place"
                ? "Pick one of the trip's cards, or a place you saved. A click on it in the note opens it."
                : "Tick the cards to show on the map. Only cards with a place can go on it."}
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <Card size="sm">
              <CardContent className="grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="note-card-search">{mode === "place" ? "Search cards and Places" : "Search cards"}</Label>
                  <Input
                    id="note-card-search"
                    value={query}
                    placeholder="Search by name"
                    autoComplete="off"
                    onChange={(event) => {
                      setQuery(event.target.value)
                      setSearched(true)
                    }}
                  />
                </div>
                <ScrollArea viewportClassName="max-h-80">
                  {groups.length + saved.length === 0 ? (
                    <p className="py-2 text-sm text-muted-foreground">
                      {page.activities.length + repeatsOf(page).length || words ? nothing : "This trip has no cards yet."}
                    </p>
                  ) : (
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                      {groups.map((group) => (
                        <section
                          key={group.label}
                          ref={group.day !== null && group.day === opensAt ? showAtTop : undefined}
                          className="grid grid-cols-[minmax(0,1fr)] gap-1"
                        >
                          <h3 className="text-xs font-medium text-muted-foreground">
                            {group.label}
                          </h3>
                          {group.cards.map((card) => {
                            const when = formatWhen(card)
                            const row = (
                              <>
                                <ActivityTypeIcon type={typeOf(card, typesById)} />
                                <span className="grid min-w-0 flex-1 text-left">
                                  <span className="truncate text-sm">{card.title}</span>
                                  {mode === "map" && !hasPosition(card) ? (
                                    <span className="truncate text-xs text-muted-foreground">No place yet</span>
                                  ) : when ? (
                                    <span className="truncate text-xs text-muted-foreground">{when}</span>
                                  ) : null}
                                </span>
                              </>
                            )
                            if (mode === "place") {
                              return (
                                <button
                                  key={card.id}
                                  type="button"
                                  className={PICK_ROW}
                                  onClick={() => onPick([card.id])}
                                >
                                  {row}
                                </button>
                              )
                            }
                            const checkId = `note-map-card-${card.id}`
                            return (
                              <label
                                key={card.id}
                                htmlFor={checkId}
                                className="flex min-w-0 items-center gap-3 rounded-md px-2 py-1.5 hover:bg-accent has-[:disabled]:opacity-60"
                              >
                                <Checkbox
                                  id={checkId}
                                  checked={picked.has(card.id)}
                                  disabled={!hasPosition(card)}
                                  onCheckedChange={() => toggle(card)}
                                />
                                {row}
                              </label>
                            )
                          })}
                        </section>
                      ))}
                      {saved.length ? (
                        <section className="grid grid-cols-[minmax(0,1fr)] gap-1">
                          <h3 className="text-xs font-medium text-muted-foreground">Your Places</h3>
                          {saved.map((item) => (
                            <button key={item.id} type="button" className={PICK_ROW} onClick={() => onPick([item.id], true)}>
                              <ActivityTypeIcon type={typeOf(item, typesById)} />
                              <span className="grid min-w-0 flex-1 text-left">
                                <span className="truncate text-sm">{item.title}</span>
                                {item.city ? <span className="truncate text-xs text-muted-foreground">{item.city.name}</span> : null}
                              </span>
                            </button>
                          ))}
                        </section>
                      ) : null}
                      {mode === "place" && held === null ? <p className="text-sm text-muted-foreground">Your saved places could not be read.</p> : null}
                    </div>
                  )}
                </ScrollArea>
              </CardContent>
            </Card>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={requestClose}>
              Cancel
            </Button>
            {mode === "map" ? (
              <Button
                type="button"
                onClick={() => {
                  if (!picked.size) {
                    showErrorToast("Tick at least one card for the map.")
                    return
                  }
                  // In the board's order, so the map's numbers follow the days.
                  // Every ticked card counts, including any the search is hiding.
                  onPick(inOrder.flatMap(({ cards }): DrawnCard[] => cards).filter((card) => picked.has(card.id)).map((card) => card.id))
                }}
              >
                {changing ? "Save changes" : "Add map"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      )}
    </FormDialog>
  )
}
