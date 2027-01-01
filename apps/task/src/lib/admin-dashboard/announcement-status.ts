import type { Announcement } from "@/lib/api/content/announcements"
import { formatUtcDate } from "@/lib/format/format-time"

/**
 * How an announcement reads in a list: whether it is showing, and the days
 * it runs. The Admin dashboard's Announcements section reads these, its rows
 * and the announcement open on the right.
 */

/** Up now, starting later, or over. */
type AnnouncementStatus = "showing" | "scheduled" | "ended"

export const announcementStatusLabels: Record<AnnouncementStatus, string> = {
  showing: "Showing",
  scheduled: "Scheduled",
  ended: "Ended",
}

/** Its dot, in the list and on the record: green up now, blue starting later, grey over. */
export const announcementStatusDot: Record<AnnouncementStatus, string> = {
  showing: "bg-green-600",
  scheduled: "bg-blue-500",
  ended: "bg-muted-foreground/40",
}

export function announcementStatus(
  announcement: Announcement,
  nowMs: number
): AnnouncementStatus {
  const endsAt = announcement.endsAt ? Date.parse(announcement.endsAt) : null
  if (endsAt !== null && endsAt <= nowMs) return "ended"
  if (Date.parse(announcement.startsAt) > nowMs) return "scheduled"
  return "showing"
}

/** The window in words: dates are whole days, kept in UTC so they never shift. */
export function windowText(announcement: Announcement) {
  const from = formatUtcDate(announcement.startsAt)
  return announcement.endsAt
    ? `${from} – ${formatUtcDate(announcement.endsAt)}`
    : `${from} – until retired`
}
