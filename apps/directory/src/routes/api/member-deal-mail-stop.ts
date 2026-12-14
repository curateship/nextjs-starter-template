import { createFileRoute } from "@tanstack/react-router"

import { handleMemberDealStopLink } from "@/server/promotions/member-deal-mail"

/**
 * The one-tap stop link at the foot of every members' deal email. Signed
 * links work without a session; the signature limits the change to one
 * member on one site.
 */
export const Route = createFileRoute("/api/member-deal-mail-stop")({
  server: {
    handlers: {
      GET: ({ request }) => handleMemberDealStopLink(request),
      POST: ({ request }) => handleMemberDealStopLink(request),
    },
  },
})
