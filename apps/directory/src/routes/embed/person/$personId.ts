import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"

import {
  personBadgeResponse,
  listingBadgeUnavailableResponse,
} from "@/server/directory/badge"
import { visitorSite } from "@/server/directory/public"

export const Route = createFileRoute("/embed/person/$personId")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          return await personBadgeResponse({
            request,
            site: await visitorSite(),
            personId: params.personId,
            requestAddress: getRequestIP({ xForwardedFor: true }) ?? "unknown",
          })
        } catch (error) {
          console.error("Person badge failed", error)
          return listingBadgeUnavailableResponse()
        }
      },
    },
  },
})
