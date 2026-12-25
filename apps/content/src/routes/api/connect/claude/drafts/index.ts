import { createFileRoute } from "@tanstack/react-router"

import { claudeDraftsResponse } from "@/server/content-app/claude-key/answer"

/** The list of drafts. Claude's key is the guard, never a sign-in (`workspace/docs/claude-key.md`). */
export const Route = createFileRoute("/api/connect/claude/drafts/")({
  server: {
    handlers: {
      GET: ({ request }) => claudeDraftsResponse(request),
    },
  },
})
