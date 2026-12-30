import { createFileRoute } from "@tanstack/react-router"

import { trackerSitemapFile } from "@/server/city-tracker/public-lists"
import { numberedSitemapResponse } from "@/server/directory/sitemap-file-route"

/** One numbered file of this site's City tracker places. `/sitemap.xml` points here. */
export const Route = createFileRoute("/city-tracker-sitemaps/$chunk")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        numberedSitemapResponse(request, params.chunk, (workspaceId, chunk) => trackerSitemapFile(workspaceId, chunk)),
    },
  },
})
