import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"

import { visitorSite } from "@/server/directory/public"
import { listingShareImageUnavailableResponse } from "@/server/directory/share-image"
import { festivalShareImageResponse } from "@/server/events/festival-share-image"

export const Route = createFileRoute("/festivals_/share-image/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          return await festivalShareImageResponse({
            request,
            site: await visitorSite(),
            slug: params.slug,
            requestAddress: getRequestIP({ xForwardedFor: true }) ?? "unknown",
          })
        } catch (error) {
          console.error("Festival share image failed", error)
          return listingShareImageUnavailableResponse()
        }
      },
    },
  },
})
