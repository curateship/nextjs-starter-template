import { createFileRoute } from "@tanstack/react-router"

import { visitorSite } from "@/server/directory/public"
import { openHousesFeedResponse } from "@/server/real-estate/open-house-calendar"

/** The site's open house subscription: every open house still to come (task real-estate/01, Part 35). */
export const Route = createFileRoute("/real-estate_/open-houses.ics")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return await openHousesFeedResponse({ site: await visitorSite() })
        } catch (error) {
          console.error("Open house calendar feed failed", error)
          return new Response("The calendar is unavailable right now.", { status: 503 })
        }
      },
    },
  },
})
