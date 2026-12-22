import { createFileRoute } from "@tanstack/react-router"

import { numberedSitemapResponse } from "@/server/directory/sitemap-file-route"
import { jobSitemapFile } from "@/server/jobs/public"

/** One numbered file of this site's open job addresses. `/sitemap.xml` points here. */
export const Route = createFileRoute("/job-sitemaps/$chunk")({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        numberedSitemapResponse(request, params.chunk, (workspaceId, chunk) =>
          jobSitemapFile(workspaceId, chunk)
        ),
    },
  },
})
