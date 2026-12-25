import { createFileRoute } from "@tanstack/react-router"

import { claudeNameResponse } from "@/server/content-app/claude-key/answer"

/** Renames one draft. Claude's key is the guard, never a sign-in (`workspace/docs/claude-key.md`). */
export const Route = createFileRoute("/api/connect/claude/drafts/$videoId/name")({
  server: {
    handlers: {
      POST: ({ request, params }) => claudeNameResponse(request, params.videoId),
    },
  },
})
