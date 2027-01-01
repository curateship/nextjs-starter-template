import { CalendarDaysIcon } from "lucide-react"

import { FeaturedSpots } from "@/components/directory/featured/featured-spots"
import type { EventsLoaded, EventsSectionProps } from "@/components/events/events-dashboard/load-section"
import { getDashboardErrorMessage } from "@/lib/api/directory/dashboard-pages"
import { type FeaturedEventRow, stopFeaturingEvent } from "@/lib/api/events/events-dashboard"
import { wallClockWithYear } from "@/lib/events/event-time"

type Data = Extract<EventsLoaded, { section: "featured" }>

/** Every event that comes first on the Events page (task events/37, Part 1). Either kind of spot ends with its event. */
export function FeaturedSection({ data: { page }, search, frame, onChanged }: EventsSectionProps<Data>) {
  return (
    <FeaturedSpots<FeaturedEventRow>
      name="featured-events"
      tab="featured"
      heading="Event"
      many="featured events"
      rows={page.rows}
      page={page}
      search={search}
      frame={frame}
      onChanged={onChanged}
      wordsOf={(row) => ({
        line: wallClockWithYear(row.eventStart, page.today),
        about: { icon: CalendarDaysIcon, label: "Event", link: { to: "/admin/events", search: { open: row.eventId } } },
        ends: row.kind === "admin" ? { short: "The event ends", long: "When the event ends" } : undefined,
        shows: "First on the Events page, with a Featured tag",
      })}
      end={({ kind, id }) => stopFeaturingEvent({ kind, id })}
      describeError={getDashboardErrorMessage}
      none="No event is featured now. Switch Featured on in an event, or a listing's owner can pay to feature theirs."
    />
  )
}
