import { createFileRoute } from "@tanstack/react-router"

import { numberedSitemapResponse } from "@/server/directory/sitemap-file-route"
import { peopleSitemapFile } from "@/server/directory-people/public-lists"

/** One numbered file of this site's people. `/sitemap.xml` points here. */
export const Route = createFileRoute("/people-sitemaps/$chunk")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        numberedSitemapResponse(request, params.chunk, (workspaceId, chunk) => peopleSitemapFile(workspaceId, chunk)),
    },
  },
})
