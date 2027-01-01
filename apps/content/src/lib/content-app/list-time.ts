import { DAY_MS, daysBetween, formatRecentDay, formatTimeAgo } from "@/lib/format/format-time"

/**
 * When something happened, as every list in Content says it (Polish/22 Part 2):
 * "Just now", "3 hours ago", "Yesterday" and "4 days ago" inside a week, then
 * the day, "Dec 10", with its year when it isn't this one.
 */
export function listTimeText(value: string | Date, now = new Date()): string {
  const at = typeof value === "string" ? new Date(value) : value
  if (Number.isNaN(at.getTime())) return "None"
  const days = daysBetween(at, now)
  if (days <= 0 || now.getTime() - at.getTime() < DAY_MS) return days === 1 ? "Yesterday" : formatTimeAgo(at)
  if (days === 1) return "Yesterday"
  return days < 7 ? `${days} days ago` : formatRecentDay(at, now)
}
