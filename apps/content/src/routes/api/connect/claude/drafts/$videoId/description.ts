import { createFileRoute } from "@tanstack/react-router"

import { claudeDescriptionResponse } from "@/server/content-app/claude-key/answer"

/** Saves one draft's description. Claude's key is the guard, never a sign-in (`workspace/docs/claude-key.md`). */
export const Route = createFileRoute("/api/connect/claude/drafts/$videoId/description")({
  server: {
    handlers: {
      POST: ({ request, params }) => claudeDescriptionResponse(request, params.videoId),
    },
  },
})
