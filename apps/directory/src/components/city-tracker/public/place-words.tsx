import * as React from "react"

import type { TrackerClock } from "@/lib/city-tracker/tracker-card"
import { standingLabel, TRACKER_STATUS_COLORS, type TrackerStanding } from "@/lib/city-tracker/tracker-fields"
import { DARKER_CHIP_LETTERS, LISTING_TYPE_COLOR_CHIPS } from "@/lib/directory/listing-types"
import { siteDay } from "@/lib/posts/site-day"
import { cn } from "@/lib/utils"

const neverChanges = () => () => {}

/**
 * The site's own day, worked out in the visitor's browser, so a page that was
 * kept still says "Opens in 12 days" with today's number (task
 * city-tracker/01, Part 21). The first drawing uses the server's day, so the
 * two never disagree while the page loads.
 */
export function useSiteToday({ today, timeZone }: TrackerClock): string {
  return React.useSyncExternalStore(
    neverChanges,
    () => siteDay(timeZone, new Date()),
    () => today
  )
}

const CHIP = "inline-flex min-h-6 items-center rounded-full px-2.5 text-xs font-medium"

/** The status in its colour, always written in words (Part 26). A place being built names its stage (Part 18). */
export function StatusChip({ place, className }: { place: Pick<TrackerStanding, "status" | "stage" | "cancelled">; className?: string }) {
  const color = TRACKER_STATUS_COLORS[place.status ?? "closed"]
  return <span className={cn(CHIP, LISTING_TYPE_COLOR_CHIPS[color], DARKER_CHIP_LETTERS[color], className)}>{standingLabel(place)}</span>
}

/** The one label beside the status: "Last day January 31", "Opens in 12 days", "Was due June 2026" or "Updated" (Part 29). */
export function PlaceTag({ children }: { children: React.ReactNode }) {
  return <span className={cn(CHIP, "bg-muted text-foreground")}>{children}</span>
}
