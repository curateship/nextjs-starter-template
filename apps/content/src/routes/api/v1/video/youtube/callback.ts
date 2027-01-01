import { createFileRoute } from "@tanstack/react-router"

import { youtubeReturnHref, type YoutubeFailure } from "@/lib/content-app/app-settings"
import { browserRedirect } from "@/server/auth/google"
import { requireAdmin } from "@/server/auth/security"
import {
  finishYoutubeConnect,
  takeYoutubeHandshake,
  YoutubeConnectError,
} from "@/server/video/youtube-oauth"

/**
 * Connect YouTube, step two: Google sends the browser back here. This is the
 * address registered in Google Cloud as the client's redirect URI.
 *
 * The handshake cookie is read and cleared first, and the `state` Google
 * echoes back has to match it, so a link somebody else built cannot connect
 * their channel to this app. Every exit goes back to YouTube in the ⋮ of
 * Projects, and one that failed carries why in the address, which is said there.
 */
export const Route = createFileRoute("/api/v1/video/youtube/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const parameters = new URL(request.url).searchParams
        const handshake = takeYoutubeHandshake()
        const back = (failure?: YoutubeFailure) => browserRedirect(youtubeReturnHref(failure))

        if (parameters.get("error") === "access_denied") {
          return back("denied")
        }
        const code = parameters.get("code")
        const state = parameters.get("state")
        if (
          parameters.get("error") ||
          !code ||
          !state ||
          !handshake ||
          state !== handshake.state
        ) {
          return back("failed")
        }

        try {
          await requireAdmin()
        } catch {
          return back("forbidden")
        }

        try {
          await finishYoutubeConnect(code, handshake.verifier)
          return back()
        } catch (error) {
          return back(error instanceof YoutubeConnectError ? error.code : "failed")
        }
      },
    },
  },
})
