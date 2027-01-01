import { createFileRoute, redirect } from "@tanstack/react-router"

import { readEventsDashboardSearch } from "@/lib/events/events-dashboard-search"

/**
 * The old address of the suggested events, in emails sent until 1 Jan 2027 and
 * in bookmarks. They are Needs you on the Events dashboard now (task
 * polish/41, Part 21), with the same search, status and open one.
 */
export const Route = createFileRoute("/_authenticated/admin/event-submissions")({
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/admin/events", search: readEventsDashboardSearch({ ...search, section: "needs" }), replace: true })
  },
})
