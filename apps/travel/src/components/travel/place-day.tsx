import * as React from "react"
import { BookmarkMinusIcon, ChevronDownIcon } from "lucide-react"

import { useBoardActions } from "@/components/travel/board-actions"
import { CHOICE_CLASS, CHOICES_CLASS, ChoicesHeading } from "@/components/travel/place-choices"
import { useTrip } from "@/components/travel/trip-context"
import { TripDayChoices } from "@/components/travel/trip-day-choices"
import { useAddPlaces } from "@/components/travel/use-add-places"
import { useDayPlan } from "@/components/travel/use-day-plan"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Separator } from "@/components/ui/separator"
import type { Activity } from "@/lib/api/travel/trips"
import { formatTime } from "@/lib/travel/board"
import { mostNights, stayWords } from "@/lib/travel/hotel-nights"

/** "Day 2 · 12:00 PM", "Days 1 to 3 · 3 nights" for a hotel, or "Ideas" (Travel features 11, parts 12 and 17). */
export function dayWords(card: Pick<Activity, "day" | "startTime" | "nights">, tripDays: number) {
  if (card.day === null) return "Ideas"
  // Nights past the trip's end aren't slept, whatever the hotel was given.
  if (card.nights) return stayWords(card.day, Math.min(card.nights, mostNights(tripDays, card.day)))
  return card.startTime ? `Day ${card.day} · ${formatTime(card.startTime)}` : `Day ${card.day}`
}

/** What Take it off the trip says, here and on a card's right-click. */
export const TAKE_OFF = { label: "Take it off the trip", line: "It stays in Places" }

/**
 * The day a place is on, as a button that changes it (Travel features 11, part
 * 13): the trip's days, then Ideas, then Take it off the trip. A move keeps the
 * time when it is free on the new day. Taken there, or coming from Ideas with
 * none, the place gets the time a new one would.
 */
export function PlaceDay({ card }: { card: Activity }) {
  const { page, readOnly } = useTrip()
  const [open, setOpen] = React.useState(false)
  const actions = useBoardActions()
  const plan = useDayPlan()
  const { timesOn } = useAddPlaces()
  const words = dayWords(card, page.trip.days)
  if (readOnly) return <span className="text-sm text-muted-foreground tabular-nums">{words}</span>

  /** Null keeps the one it has. */
  const newTime = (day: number) => {
    if (card.nights || card.locked) return null
    if (card.startTime ? !plan.isTaken(day, card) : card.day !== null) return null
    return timesOn(day, [card])[0]
  }
  async function move(day: number | null) {
    if (day === card.day) {
      setOpen(false)
      return
    }
    const time = day === null ? null : newTime(day)
    const ok = await actions.moveTo(card, day, undefined, undefined, time ? new Map([[card.id, time]]) : undefined)
    if (ok) setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="tabular-nums" aria-label={`${card.title}: ${words}`}>
          {words}
          <ChevronDownIcon className="size-3.5 text-muted-foreground" aria-hidden />
        </Button>
      </PopoverTrigger>
      {/* A click in here is no click on the row it hangs from. */}
      <PopoverContent align="end" aria-label="Move to a day" className={CHOICES_CLASS} onClick={(event) => event.stopPropagation()}>
        <ChoicesHeading>{card.title}</ChoicesHeading>
        <TripDayChoices
          on={card.day}
          busy={actions.busy}
          timeOn={(day) => {
            const time = newTime(day) ?? card.startTime
            return time && formatTime(time)
          }}
          onPick={(day) => void move(day)}
        />
        {card.place ? (
          <>
            <Separator className="my-1" />
            <button
              type="button"
              className={CHOICE_CLASS}
              disabled={actions.busy}
              onClick={() => void actions.takeOff(card).then((ok) => (ok ? setOpen(false) : undefined))}
            >
              <BookmarkMinusIcon className="size-4 shrink-0" aria-hidden />
              <span className="grid min-w-0">
                <span>{TAKE_OFF.label}</span>
                <span className="text-xs text-muted-foreground">{TAKE_OFF.line}</span>
              </span>
            </button>
          </>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}
