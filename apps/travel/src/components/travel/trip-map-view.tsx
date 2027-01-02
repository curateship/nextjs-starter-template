import { useCardMenu } from "@/components/travel/card-menu"
import { DayStrip } from "@/components/travel/day-strip"
import { GoogleMap, type MapPin } from "@/components/travel/google-map"
import { DAY_COLORS, IDEAS_COLOR, repeatPinColor } from "@/lib/travel/day-colors"
import { HiddenByFilter } from "@/components/travel/hidden-line"
import { HoldRows, holdMark } from "@/components/shared/hold-rows"
import { useRepeatMenu } from "@/components/travel/repeat-menu"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { useDayLabel } from "@/components/travel/use-day-label"
import { ScrollArea } from "@/components/ui/scroll-area"
import type { Activity } from "@/lib/api/travel/trips"
import { boardColumns, dayOfColumn, formatTime } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { isRepeatCard, onceEach, type DrawnCard, type RepeatCard } from "@/lib/travel/repeat-cards"
import { cn } from "@/lib/utils"

const ALL_DAYS = "all"
const IDEAS = "ideas"
const NOT_DAYS = [
  { value: ALL_DAYS, label: "Every day" },
  { value: IDEAS, label: "Ideas" },
] as const

/** What the Map tab shows: one day, the places in Ideas, or every day when null. */
export type MapPick = number | typeof IDEAS | null

const colorOf = (day: number) => DAY_COLORS[(day - 1) % DAY_COLORS.length]

/** The cards with a map position, the ones the map can draw. */
const placedOf = <T extends DrawnCard>(cards: readonly T[]) => cards.filter((card) => typeof card.place?.lat === "number" && typeof card.place.lng === "number")

/**
 * The Map tab (task part 42): the activities that have an address, as pins
 * numbered in each day's order, one colour per day, joined in that order by a
 * straight line in the day's colour (Travel features part 4). A day picker narrows it
 * to one day. Clicking a pin opens that activity in the right panel, and the
 * open one's pin is bigger (Travel features 6, part 11).
 * Activities with no address are listed under the map so none is lost. The map
 * fills the panel, as Places' does, and a line says how many the search or
 * Filter hides (Travel polish 5, parts 6 and 7). A right-click in that list
 * has the activity's own menu. The day picker has Ideas too: its places as grey numbered pins with no line between them. Every day
 * leaves them out (Travel polish 6, part 16). A repeat is one pin on Every day,
 * apart from the days' lines, and on one day it is in that day's order
 * (Travel features 9, part 27). With one day picked, a pin with a start time
 * says it in place of its number (part 140).
 */
export function TripMapView({
  activities,
  repeats = [],
  day: picked,
  onDay,
  onShowAll,
}: {
  activities: Activity[]
  repeats?: readonly RepeatCard[]
  day: MapPick
  onDay: (day: MapPick) => void
  /** Turns off the search and Filter. Left off while nothing at all matches them. */
  onShowAll?: () => void
}) {
  const dayLabel = useDayLabel()
  const { page, typesById, openActivity, openActivityId } = useTrip()
  const { trip } = page
  const cardMenu = useCardMenu()
  const repeatMenu = useRepeatMenu()
  const today = todaysDay(trip)
  /** The picked days, or Ideas alone as the one with no day. */
  const picks = (cards: readonly DrawnCard[]) =>
    [...boardColumns(trip.days, cards)]
      .map(([key, held]) => ({ day: dayOfColumn(key), cards: held }))
      .filter(({ day }) => (picked === IDEAS ? day === null : day !== null && (picked === null || day === picked)))
  // On Every day each repeat is there once, for each place it has. On one day it is one of that day's.
  const once =
    picked === null ? onceEach(repeats, today ?? 1, ({ place }) => (place ? `${place.lat} ${place.lng}` : "")) : []
  const days = picks(typeof picked === "number" ? [...activities, ...repeats.filter((card) => card.day === picked)] : activities)
  const count = (cards: readonly DrawnCard[]) => picks(cards).reduce((sum, { cards: held }) => sum + held.length, 0)
  const hidden = count(page.activities) - count(activities)
  const pins = days.flatMap(({ day, cards }) =>
    placedOf(cards).map((card, index): MapPin => {
      const at = card.startTime && formatTime(card.startTime)
      return {
        id: card.id,
        lat: card.place!.lat!,
        lng: card.place!.lng!,
        // One day alone says when each is (Travel features 9, part 140), and AM or PM is in the words on hover.
        ...(typeof picked === "number" && at ? { label: at.split(" ")[0], time: true } : { label: String(index + 1) }),
        title: `${day === null ? "Ideas" : dayLabel(day, trip.startDate)}: ${card.title}${at ? ` at ${at}` : ""}`,
        color: day === null ? IDEAS_COLOR : colorOf(day),
      }
    })
  )
  pins.push(
    ...placedOf(once).map((card) => ({
      id: card.id,
      lat: card.place!.lat!,
      lng: card.place!.lng!,
      label: "\u21bb",
      title: `Repeats: ${card.title}`,
      color: repeatPinColor(card.repeat),
    }))
  )
  // The pin of an open repeat is the one for all its days, whichever of them is open.
  const openSeries = repeats.find((card) => card.id === openActivityId)?.repeat.seriesId
  const openId = once.find((card) => card.repeat.seriesId === openSeries)?.id ?? openActivityId
  // A straight line through each day's pins in order, in the day's colour (Tyler, 3 Nov 2026: "Straight lines").
  const lines = days.flatMap(({ day, cards }) =>
    day === null
      ? []
      : [
          {
            id: `day-${day}`,
            color: colorOf(day),
            points: placedOf(cards).map((card) => ({ lat: card.place!.lat!, lng: card.place!.lng! })),
          },
        ]
  )
  const unplaced = days.flatMap(({ day, cards }) =>
    cards
      .filter((card) => card.place?.lat === null || card.place?.lat === undefined)
      .map((card) => ({ card, on: day === null ? "Ideas" : `Day ${day}` }))
  )
  unplaced.push(...once.filter((card) => card.place?.lat == null).map((card) => ({ card, on: "Repeats" })))

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <HiddenByFilter count={hidden} onShow={onShowAll} />
      <DayStrip value={picked ?? ALL_DAYS} others={NOT_DAYS} allDays={ALL_DAYS} onPick={(day) => onDay(day === ALL_DAYS ? null : day)} />
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <GoogleMap
        className="min-h-64 flex-1"
        pins={pins}
        lines={lines}
        openId={openId}
        onPick={openActivity}
        emptyText={
          hidden
            ? "No activity the filter shows has an address from Google."
            : "No activity here has an address from Google yet."
        }
      />
      {unplaced.length ? (
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-1">
          <p className="text-xs font-medium text-muted-foreground">Not on the map, with no address picked from Google</p>
          <HoldRows
            rightClick={cardMenu.openMenu !== undefined}
            onHold={({ id, ...at }) => {
              const card = unplaced.find((each) => each.card.id === id)?.card
              if (card && isRepeatCard(card)) repeatMenu.openMenu?.(card, at)
              else cardMenu.openMenu?.(id, at)
            }}
          >
          <ScrollArea viewportClassName="max-h-40">
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              {unplaced.map(({ card, on }) => (
                <li key={card.id}>
                  <button
                    type="button"
                    {...holdMark(card.id)}
                    onClick={() => openActivity(card.id)}
                    className={cn(
                      "flex w-full min-w-0 items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      card.id === openId && "bg-accent"
                    )}
                  >
                    <ActivityTypeIcon type={typeOf(card, typesById)} />
                    <span className="truncate">{card.title}</span>
                    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{on}</span>
                  </button>
                </li>
              ))}
            </ul>
          </ScrollArea>
          </HoldRows>
        </div>
      ) : null}
      </div>
      {cardMenu.menu}
      {repeatMenu.menu}
    </div>
  )
}
