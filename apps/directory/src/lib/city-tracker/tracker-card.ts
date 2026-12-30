import type { TrackerCardStyle, TrackerFace, TrackerPlaceKind, TrackerStanding } from "@/lib/city-tracker/tracker-fields"
import { plural } from "@/lib/format/plural"

/** A place as every list on the site draws it (task city-tracker/01, Parts 26 to 29). Browser-safe. */
export type PublicTrackerCard = TrackerFace &
  TrackerStanding & {
    id: string
    slug: string
    name: string
    kind: Pick<TrackerPlaceKind, "name" | "slug" | "icon"> | null
    neighbourhood: string
    /** The one answer its kind shows on the card, or "". */
    fact: string
    /** The site's own day of the last change visitors could see. */
    changedDay: string | null
  }

/**
 * The site's own day when the page was made, and its zone, so a browser can
 * work "Opens in 12 days" out again for a page that was kept (Part 21).
 */
export type TrackerClock = { today: string; timeZone: string }

export type TrackerCardList = { places: PublicTrackerCard[]; style: TrackerCardStyle; clock: TrackerClock }

export const trackerPlacesText = (count: number) => `${count.toLocaleString("en-US")} ${plural(count, "place", "places")}`
