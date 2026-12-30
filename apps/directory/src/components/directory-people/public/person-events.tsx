import { Link } from "@tanstack/react-router"

import { Card, CardContent } from "@/components/ui/card"
import type { PersonEvents } from "@/lib/directory-people/person-elsewhere"
import { plural } from "@/lib/format/plural"
import { focusRing } from "@/lib/layout/focus-ring"
import { cn } from "@/lib/utils"

/** "Upcoming events" on a person's page: the next six, and how many are over (task people/01, Part 43). */
export function PersonEventsCard({ events }: { events: PersonEvents | null }) {
  if (!events || (!events.upcoming.length && !events.past)) return null
  const after = [
    events.more ? `${events.more} more to come` : "",
    events.past ? `${events.past} past ${plural(events.past, "event", "events")}` : "",
  ].filter(Boolean)
  return (
    <Card>
      <CardContent className="grid gap-3">
        <h2 className="text-lg font-semibold">{events.upcoming.length ? "Upcoming events" : "Events"}</h2>
        {events.upcoming.length ? (
          <ul className="grid">
            {events.upcoming.map((event) => (
              <li key={event.id} className="flex flex-wrap items-baseline gap-x-2 text-sm">
                <Link
                  to="/events/$slug"
                  params={{ slug: event.slug }}
                  className={cn("rounded-sm py-0.5 font-medium wrap-anywhere hover:underline", focusRing)}
                >
                  {event.title}
                </Link>
                <span className="text-muted-foreground">
                  {event.day}, {event.time}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {after.length ? <p className="text-sm text-muted-foreground">{after.join(", ")}</p> : null}
      </CardContent>
    </Card>
  )
}
