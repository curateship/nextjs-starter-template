import { createFileRoute } from "@tanstack/react-router"

import { findCurrentUser } from "@/server/auth/security"
import { visitorSite } from "@/server/directory/public"
import { openHouseCalendarResponse } from "@/server/real-estate/open-house-calendar"

/** One open house as a file Apple Calendar and Outlook open (task real-estate/01, Part 34). `?t=` says which one. */
export const Route = createFileRoute("/real-estate_/$slug/open-house.ics")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const openHouseId = new URL(request.url).searchParams.get("t") ?? ""
        if (!/^[A-Za-z0-9-]{1,36}$/.test(openHouseId)) return new Response("Not found", { status: 404 })
        try {
          return await openHouseCalendarResponse({
            site: await visitorSite(),
            slug: params.slug,
            openHouseId,
            isSignedIn: async () => Boolean(await findCurrentUser().catch(() => null)),
          })
        } catch (error) {
          console.error("Open house calendar file failed", error)
          return new Response("The calendar file is unavailable right now.", { status: 503 })
        }
      },
    },
  },
})
