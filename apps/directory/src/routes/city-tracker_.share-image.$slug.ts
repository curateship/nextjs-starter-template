import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"

import { trackerShareImageResponse } from "@/server/city-tracker/share-image"
import { visitorSite } from "@/server/directory/public"
import { listingShareImageUnavailableResponse } from "@/server/directory/share-image"

export const Route = createFileRoute("/city-tracker_/share-image/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          return await trackerShareImageResponse({
            request,
            site: await visitorSite(),
            slug: params.slug,
            requestAddress: getRequestIP({ xForwardedFor: true }) ?? "unknown",
          })
        } catch (error) {
          console.error("Place share image failed", error)
          return listingShareImageUnavailableResponse()
        }
      },
    },
  },
})
