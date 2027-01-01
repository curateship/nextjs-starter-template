import { Link } from "@tanstack/react-router"
import { CalendarDaysIcon, ListIcon, MapIcon } from "lucide-react"

import {
  LineTabTrack,
  lineTabProps,
} from "@/components/directory/public/line-tabs"
import type { EventView, EventsPageSearch } from "@/lib/events/events-page"

const VIEWS: { view: EventView; label: string; Icon: typeof ListIcon }[] = [
  { view: "list", label: "List", Icon: ListIcon },
  { view: "month", label: "Month", Icon: CalendarDaysIcon },
  { view: "map", label: "Map", Icon: MapIcon },
]

/**
 * List, Month or Map, as underlined tabs at the end of the row over the list
 * (Tyler's drawing of 25 Nov 2026), and as links the way the directory's grid
 * and map switch is: a month is a page that can be sent to somebody and come
 * back to with Back.
 *
 * Switching from one day's list to the month opens that day's month. A
 * category filter comes along everywhere. The list and the map share the
 * rest of their filters (the words, the dates, the place and the distance),
 * so switching between those two keeps them; the month drops them.
 *
 * Map is left out until the site has a key for the map, as on the Directory
 * and Real estate pages. An old link to the map still opens, and says there
 * is none yet.
 */
export function EventViewSwitch({
  current,
  hasMap,
  month,
  category,
  filters,
}: {
  current: EventView
  /** Whether the site has a map to show. Without one there is no Map. */
  hasMap: boolean
  /** "2026-10", the month the month view should open on, if not this one. */
  month?: string
  /** The category the page is narrowed to, kept on every view. */
  category?: string
  /** The list's and the map's own filters, kept between the two. */
  filters?: EventsPageSearch
}) {
  return (
    <LineTabTrack label="Show events as">
      {VIEWS.filter(({ view }) => view !== "map" || hasMap).map(({ view, label, Icon }) => (
        <Link
          key={view}
          to="/events"
          search={
            view === "month"
              ? { view, month, category }
              : view === "map"
                ? { view, ...filters, category }
                : { ...filters, category }
          }
          // Only an exact match is current: "List" is part of every address.
          activeOptions={{ exact: true }}
          {...lineTabProps(view === current)}
        >
          <Icon aria-hidden="true" className="size-4" />
          {/* Icons alone below a tablet, so the row stays one line. */}
          <span className="sr-only md:not-sr-only">{label}</span>
        </Link>
      ))}
    </LineTabTrack>
  )
}
