import { createFileRoute } from "@tanstack/react-router"

import { claudeDraftResponse } from "@/server/content-app/claude-key/answer"

/** One draft. Claude's key is the guard, never a sign-in (`workspace/docs/claude-key.md`). */
export const Route = createFileRoute("/api/connect/claude/drafts/$videoId/")({
  server: {
    handlers: {
      GET: ({ request, params }) => claudeDraftResponse(request, params.videoId),
    },
  },
})
