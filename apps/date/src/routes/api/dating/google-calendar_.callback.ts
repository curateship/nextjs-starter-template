import { createFileRoute } from "@tanstack/react-router"

import { browserRedirect } from "@/server/auth/google"
import { findCurrentUser } from "@/server/auth/security"
import { finishCalendarConnect, takeCalendarHandshake } from "@/server/dating/google-calendar"
import { requestMember } from "@/server/dating/members"

/**
 * Connect Google Calendar, step two: Google sends the browser back here.
 *
 * The handshake cookie is read and cleared first, and Google's `state` has to
 * match it, so a link somebody else built cannot connect their calendar to
 * this account. The member signed in now must be the one who asked, on the
 * same site, and the calendar is kept against them. Every exit goes back to
 * the Dating dashboard, with a word that opens its settings ⋮ and says how it
 * went.
 */
export const Route = createFileRoute("/api/dating/google-calendar_/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const parameters = new URL(request.url).searchParams
        const handshake = takeCalendarHandshake(parameters.get("state"))
        if (parameters.get("error") === "access_denied") return browserRedirect("/admin/dating?google=denied")
        const code = parameters.get("code")
        if (!handshake || !code) return browserRedirect("/admin/dating?google=failed")
        const user = await findCurrentUser()
        if (!user) return browserRedirect("/login?redirect=/admin/dating")
        try {
          const member = await requestMember(user.id)
          if (handshake.userId !== member.userId || handshake.workspaceId !== member.workspaceId) {
            return browserRedirect("/admin/dating?google=failed")
          }
          await finishCalendarConnect(member, code, handshake.verifier)
          return browserRedirect("/admin/dating?google=connected")
        } catch (error) {
          console.error("Google Calendar could not be connected", error)
          return browserRedirect("/admin/dating?google=failed")
        }
      },
    },
  },
})
