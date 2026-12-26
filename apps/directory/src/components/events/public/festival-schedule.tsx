import { useNavigate } from "@tanstack/react-router"

import { EventFilterMenu } from "@/components/events/public/event-filters"
import { EventRow } from "@/components/events/public/event-list"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import type { FestivalEventRow } from "@/lib/api/events/public-festivals"
import { eventListDay, formatEventDayHeading } from "@/lib/events/event-time"
import { festivalSchedule, type FestivalScheduleSearch } from "@/lib/events/festival-schedule"

/**
 * A festival's schedule: its events under a heading for each day, soonest
 * first, with a dropdown for the category and one for the place. Both live in
 * the address, so a shared link opens the same list.
 *
 * An event over several days is listed once, under its first day, with its
 * whole span on it. On a phone a festival longer than one day has a row of day
 * buttons that jump down to each day.
 */
export function FestivalSchedule({
  slug,
  events,
  today,
  search,
}: {
  slug: string
  events: FestivalEventRow[]
  /** The site's today, "2026-07-04". */
  today: string
  search: FestivalScheduleSearch
}) {
  const navigate = useNavigate()
  const shown = festivalSchedule(events, search)
  const pick = (patch: FestivalScheduleSearch) =>
    void navigate({
      to: "/festivals/$slug",
      params: { slug },
      search: { category: shown.category, place: shown.place, ...patch },
      // A filter narrows the list under the visitor's hand, so the page stays put.
      resetScroll: false,
    })
  const clear = () => pick({ category: undefined, place: undefined })

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-x-6.5 gap-y-2">
        <h2 className="grow text-xl font-semibold">Schedule</h2>
        {shown.categories.length ? (
          <EventFilterMenu
            align="end"
            label="Category"
            all="All categories"
            allCount={shown.allCategories}
            choices={shown.categories}
            current={shown.category}
            onChange={(category) => pick({ category })}
          />
        ) : null}
        {shown.places.length ? (
          <EventFilterMenu
            align="end"
            label="Place"
            all="All places"
            allCount={shown.allPlaces}
            choices={shown.places}
            current={shown.place}
            onChange={(place) => pick({ place })}
          />
        ) : null}
        {/* While nothing matches, the empty card under this row has the button. */}
        {(shown.category || shown.place) && shown.days.length ? (
          <Button type="button" variant="ghost" size="sm" onClick={clear}>
            Clear all
          </Button>
        ) : null}
      </div>

      {shown.days.length > 1 ? (
        <nav aria-label="Days" className="flex gap-2 overflow-x-auto pb-1 sm:hidden">
          {shown.days.map(({ date }) => (
            <Button
              key={date}
              type="button"
              variant="outline"
              className="shrink-0"
              onClick={() => {
                const heading = document.getElementById(dayId(date))
                heading?.scrollIntoView({ block: "start" })
                heading?.focus({ preventScroll: true })
              }}
            >
              {date === today ? "Today" : dayButton(date)}
            </Button>
          ))}
        </nav>
      ) : null}

      {shown.days.length ? (
        <div className="flex flex-col gap-8">
          {shown.days.map((day) => (
            <section key={day.date}>
              <h3
                id={dayId(day.date)}
                tabIndex={-1}
                className="scroll-mt-24 border-b pb-3 text-base font-semibold outline-none"
              >
                {day.date === today ? "Today, " : ""}
                {formatEventDayHeading(day.date)}
              </h3>
              <ul className="divide-y">
                {day.events.map((event) => (
                  <li key={event.id}>
                    <EventRow event={event} onSchedule />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-6">
            <p className="text-center text-sm text-muted-foreground">No events match.</p>
            <Button type="button" variant="outline" size="sm" onClick={clear}>
              Clear all
            </Button>
          </CardContent>
        </Card>
      )}
    </section>
  )
}

const dayId = (date: string) => `day-${date}`

/** "Fri 3". */
function dayButton(date: string): string {
  const { weekday, day } = eventListDay(date)
  return `${weekday.charAt(0)}${weekday.slice(1).toLowerCase()} ${day}`
}
