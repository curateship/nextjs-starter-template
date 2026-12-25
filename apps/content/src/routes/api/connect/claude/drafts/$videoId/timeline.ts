import { createFileRoute } from "@tanstack/react-router"

import { claudeTimelineResponse } from "@/server/content-app/claude-key/answer"

/** Saves one draft's timeline. Claude's key is the guard, never a sign-in (`workspace/docs/claude-key.md`). */
export const Route = createFileRoute("/api/connect/claude/drafts/$videoId/timeline")({
  server: {
    handlers: {
      POST: ({ request, params }) => claudeTimelineResponse(request, params.videoId),
    },
  },
})
