import { createFileRoute } from "@tanstack/react-router"

import { awardPosterResponse } from "@/server/directory/award-poster"
import { visitorSite } from "@/server/directory/public"

/** The printable "Vote for us" poster with a QR, for an owner's place in an open vote. */
export const Route = createFileRoute("/awards_/$slug/poster")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        try {
          return await awardPosterResponse({
            site: await visitorSite(),
            slug: params.slug,
            forListing: new URL(request.url).searchParams.get("for"),
          })
        } catch (error) {
          console.error("Award poster failed", error)
          return new Response("The poster is unavailable right now.", { status: 503 })
        }
      },
    },
  },
})
