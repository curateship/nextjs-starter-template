import { createFileRoute } from "@tanstack/react-router"

import { youtubeReturnHref } from "@/lib/content-app/app-settings"
import { browserRedirect } from "@/server/auth/google"
import { requireAdmin } from "@/server/auth/security"
import {
  rememberYoutubeHandshake,
  startYoutubeConnect,
} from "@/server/video/youtube-oauth"

/**
 * Connect YouTube, step one: send the admin to Google's consent screen
 * (`workspace/docs/retention-curve.md`).
 *
 * A plain link from YouTube in the ⋮ of Projects. It writes nothing to the database;
 * the state it puts in the cookie is the guard for the step that does.
 */
export const Route = createFileRoute("/api/v1/video/youtube/connect")({
  server: {
    handlers: {
      GET: async () => {
        try {
          await requireAdmin()
        } catch {
          return browserRedirect(youtubeReturnHref("forbidden"))
        }
        try {
          const handshake = await startYoutubeConnect()
          rememberYoutubeHandshake(handshake)
          return browserRedirect(handshake.authorizeUrl)
        } catch {
          return browserRedirect(youtubeReturnHref("client_missing"))
        }
      },
    },
  },
})
