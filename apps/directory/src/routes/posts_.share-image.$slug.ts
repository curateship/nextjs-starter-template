import { createFileRoute } from "@tanstack/react-router"
import { getRequestIP } from "@tanstack/react-start/server"

import { visitorSite } from "@/server/directory/public"
import { listingShareImageUnavailableResponse } from "@/server/directory/share-image"
import { postShareImageResponse } from "@/server/posts/share-image"

export const Route = createFileRoute("/posts_/share-image/$slug")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        try {
          return await postShareImageResponse({
            request,
            site: await visitorSite(),
            slug: params.slug,
            requestAddress: getRequestIP({ xForwardedFor: true }) ?? "unknown",
          })
        } catch (error) {
          console.error("Post share image failed", error)
          return listingShareImageUnavailableResponse()
        }
      },
    },
  },
})
