import { createFileRoute } from "@tanstack/react-router"

import { handleRealEstateMailStop } from "@/server/real-estate/alert-mail"

/**
 * The stop link at the foot of every real estate email (task real-estate/01,
 * Parts 40 and 41). Signed links work without a session; the signature limits
 * the change to the one account's emails from the one site. Opening the link
 * shows a page with one button and changes nothing. The button, and an
 * inbox's own Unsubscribe button, post here, and that stops the emails.
 */
export const Route = createFileRoute("/api/real-estate-mail-stop")({
  server: {
    handlers: {
      GET: ({ request }) => handleRealEstateMailStop(request),
      POST: ({ request }) => handleRealEstateMailStop(request),
    },
  },
})
