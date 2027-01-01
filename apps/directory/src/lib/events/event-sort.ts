/**
 * The Events screen's list state, named once so the route's address reader,
 * the endpoint and the table headers agree on what may appear in the address.
 * The status filter is the listings one, because the two statuses are the same.
 */

import type { EventTab } from "@/lib/events/events-dashboard-search"

export const EVENT_SORT_COLUMNS = [
  "title",
  "status",
  "date",
  "views",
  "updated",
] as const

export type EventSortColumn = (typeof EVENT_SORT_COLUMNS)[number]

/** The list opens on the event's date. */
export const DEFAULT_EVENT_SORT: EventSortColumn = "date"

/** Words read A to Z; dates and counts start with the biggest first. Upcoming starts with the event that is soonest. */
export function eventSortDirection(column: EventSortColumn, tab?: EventTab): "asc" | "desc" {
  if (column === "date" && tab === "upcoming") return "asc"
  return column === "date" || column === "updated" || column === "views"
    ? "desc"
    : "asc"
}
