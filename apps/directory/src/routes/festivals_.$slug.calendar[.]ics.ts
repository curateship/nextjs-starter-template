import { createFileRoute } from "@tanstack/react-router"

import { findCurrentUser } from "@/server/auth/security"
import { visitorSite } from "@/server/directory/public"
import { festivalCalendarFileResponse } from "@/server/events/calendar"

/** Every event of one published festival, for "Add all to calendar". */
export const Route = createFileRoute("/festivals_/$slug/calendar.ics")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          return await festivalCalendarFileResponse({
            site: await visitorSite(),
            slug: params.slug,
            isSignedIn: async () => Boolean(await findCurrentUser().catch(() => null)),
          })
        } catch (error) {
          console.error("Festival calendar file failed", error)
          return new Response("The calendar file is unavailable right now.", { status: 503 })
        }
      },
    },
  },
})
