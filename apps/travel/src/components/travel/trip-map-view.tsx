import { GoogleMap } from "@/components/travel/google-map"
import { dayLabel } from "@/components/travel/new-activity"
import { DAY_COLORS, IDEAS_COLOR } from "@/lib/travel/day-colors"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Activity } from "@/lib/api/travel/trips"
import { boardColumns, dayOfColumn } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { cn } from "@/lib/utils"

const ALL_DAYS = "all"
const IDEAS = "ideas"

/** What the Map tab shows: one day, the places in Ideas, or every day when null. */
export type MapPick = number | typeof IDEAS | null

const colorOf = (day: number) => DAY_COLORS[(day - 1) % DAY_COLORS.length]

/** The cards with a map position, the ones the map can draw. */
const placedOf = (cards: Activity[]) => cards.filter((card) => typeof card.place?.lat === "number" && typeof card.place.lng === "number")

/**
 * The Map tab (task part 42): the activities that have an address, as pins
 * numbered in each day's order, one colour per day, joined in that order by a
 * straight line in the day's colour (Travel features part 4). A day picker narrows it
 * to one day. Clicking a pin opens that activity in the right panel, and the
 * open one's pin is bigger (Travel features 6, part 11).
 * Activities with no address are listed under the map so none is lost. The map
 * fills the panel, as Places' does, and a line says how many the search or
 * Filter hides (Travel polish 5, parts 6 and 7). The day picker's last row is
 * Ideas: its places as grey numbered pins with no line between them. Every day
 * leaves them out (Travel polish 6, part 16).
 */
export function TripMapView({
  activities,
  day: picked,
  onDay,
}: {
  activities: Activity[]
  day: MapPick
  onDay: (day: MapPick) => void
}) {
  const { page, typesById, openActivity, openActivityId } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  /** The picked days, or Ideas alone as the one with no day. */
  const picks = (cards: Activity[]) =>
    [...boardColumns(trip.days, cards)]
      .map(([key, held]) => ({ day: dayOfColumn(key), cards: held }))
      .filter(({ day }) => (picked === IDEAS ? day === null : day !== null && (picked === null || day === picked)))
  const days = picks(activities)
  const count = (cards: Activity[]) => picks(cards).reduce((sum, { cards: held }) => sum + held.length, 0)
  const hidden = count(page.activities) - count(activities)
  const pins = days.flatMap(({ day, cards }) =>
    placedOf(cards).map((card, index) => ({
      id: card.id,
      lat: card.place!.lat!,
      lng: card.place!.lng!,
      label: String(index + 1),
      title: `${day === null ? "Ideas" : dayLabel(day, trip.startDate)}: ${card.title}`,
      color: day === null ? IDEAS_COLOR : colorOf(day),
    }))
  )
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

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Label htmlFor="trip-map-day">Day</Label>
        <Select
          value={picked === null ? ALL_DAYS : String(picked)}
          onValueChange={(value) => onDay(value === ALL_DAYS ? null : value === IDEAS ? IDEAS : Number(value))}
        >
          <SelectTrigger id="trip-map-day" className="w-fit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_DAYS}>Every day</SelectItem>
            {Array.from({ length: trip.days }, (_, index) => (
              <SelectItem key={index} value={String(index + 1)}>
                {dayLabel(index + 1, trip.startDate, today)}
              </SelectItem>
            ))}
            <SelectItem value={IDEAS}>Ideas</SelectItem>
          </SelectContent>
        </Select>
        {hidden ? <span className="text-xs text-muted-foreground">{hidden} hidden by the filter</span> : null}
      </div>
      <GoogleMap
        className="min-h-64 flex-1"
        pins={pins}
        lines={lines}
        openId={openActivityId}
        onPick={openActivity}
        emptyText={
          hidden
            ? "No activity the filter shows has an address from Google."
            : "No activity here has an address from Google yet. Pick one on an activity's Place line."
        }
      />
      {unplaced.length ? (
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-1">
          <p className="text-xs font-medium text-muted-foreground">Not on the map, with no address picked from Google</p>
          <ScrollArea viewportClassName="max-h-40">
            <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
              {unplaced.map(({ card, on }) => (
                <li key={card.id}>
                  <button
                    type="button"
                    onClick={() => openActivity(card.id)}
                    className={cn(
                      "flex w-full min-w-0 items-center gap-2 rounded px-1 py-0.5 text-left text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                      card.id === openActivityId && "bg-accent"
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
        </div>
      ) : null}
    </div>
  )
}
