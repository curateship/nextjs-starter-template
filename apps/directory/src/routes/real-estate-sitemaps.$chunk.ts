import { createFileRoute } from "@tanstack/react-router"

import { numberedSitemapResponse } from "@/server/directory/sitemap-file-route"
import { realEstateSitemapFile } from "@/server/real-estate/public-lists"

/** One numbered file of this site's active property addresses. `/sitemap.xml` points here. */
export const Route = createFileRoute("/real-estate-sitemaps/$chunk")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        numberedSitemapResponse(request, params.chunk, (workspaceId, chunk) => realEstateSitemapFile(workspaceId, chunk)),
    },
  },
})
