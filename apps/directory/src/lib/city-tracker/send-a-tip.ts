import type { TrackerStatus } from "@/lib/city-tracker/tracker-fields"

/** The public form at /send-a-tip (task city-tracker/01, Part 12), its words and its limits. Browser-safe. */

export const TIP_WORDS_MAX = 1000
export const TIP_EMAIL_MAX = 255

export const TIPS_PER_HOUR = 5
export const TIPS_PER_EMAIL = 3
export const SITE_TIPS_PER_HOUR = 30
export const TIP_RESENDS_PER_HOUR = 3

/** What happened, as the form asks it. */
export const TIP_WHAT_LABELS: Record<TrackerStatus, string> = {
  soon: "Opening soon",
  building: "Being built",
  open: "Opened",
  closed: "Closed",
}
