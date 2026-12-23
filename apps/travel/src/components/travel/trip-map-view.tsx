import { GoogleMap } from "@/components/travel/google-map"
import { dayLabel } from "@/components/travel/new-activity"
import { DAY_COLORS } from "@/lib/travel/day-colors"
import { typeOf, useTrip } from "@/components/travel/trip-context"
import { ActivityTypeIcon } from "@/components/travel/type-icon"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Activity } from "@/lib/api/travel/trips"
import { boardColumns } from "@/lib/travel/board"
import { todaysDay } from "@/lib/travel/dates"
import { cn } from "@/lib/utils"

const ALL_DAYS = "all"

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
 * Filter hides (Travel polish 5, parts 6 and 7).
 */
export function TripMapView({
  activities,
  day: picked,
  onDay,
}: {
  activities: Activity[]
  /** The one day showing; null is every day. */
  day: number | null
  onDay: (day: number | null) => void
}) {
  const { page, typesById, openActivity, openActivityId } = useTrip()
  const { trip } = page
  const today = todaysDay(trip)
  const columns = boardColumns(trip.days, activities)
  columns.delete("ideas")
  const days = [...columns.entries()]
    .map(([, cards], index) => ({ day: index + 1, cards }))
    .filter(({ day }) => picked === null || day === picked)
  const onDays = (cards: Activity[]) =>
    cards.filter((card) => card.day !== null && card.day <= trip.days && (picked === null || card.day === picked)).length
  const hidden = onDays(page.activities) - onDays(activities)
  const pins = days.flatMap(({ day, cards }) =>
    placedOf(cards).map((card, index) => ({
      id: card.id,
      lat: card.place!.lat!,
      lng: card.place!.lng!,
      label: String(index + 1),
      title: `${dayLabel(day, trip.startDate)}: ${card.title}`,
      color: DAY_COLORS[(day - 1) % DAY_COLORS.length],
    }))
  )
  // A straight line through each day's pins in order, in the day's colour (Tyler, 3 Nov 2026: "Straight lines").
  const lines = days.map(({ day, cards }) => ({
    id: `day-${day}`,
    color: DAY_COLORS[(day - 1) % DAY_COLORS.length],
    points: placedOf(cards).map((card) => ({ lat: card.place!.lat!, lng: card.place!.lng! })),
  }))
  const unplaced = days.flatMap(({ cards }) => cards.filter((card) => card.place?.lat === null || card.place?.lat === undefined))

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Label htmlFor="trip-map-day">Day</Label>
        <Select
          value={picked === null ? ALL_DAYS : String(picked)}
          onValueChange={(value) => onDay(value === ALL_DAYS ? null : Number(value))}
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
        <div className="grid shrink-0 gap-1">
          <p className="text-xs font-medium text-muted-foreground">Not on the map, with no address picked from Google</p>
          <ScrollArea viewportClassName="max-h-40">
            <ul className="grid gap-0.5">
              {unplaced.map((card) => (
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
