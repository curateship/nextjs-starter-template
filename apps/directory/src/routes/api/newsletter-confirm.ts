import { createFileRoute } from "@tanstack/react-router"

import { newsletterConfirmPage } from "@/server/newsletter/sign-ups"

/**
 * The link in a newsletter's "confirm your email" message. Not signed in and
 * not origin-checked, because it is opened from an inbox: the secret in the
 * address stands in for both, as it does on `/api/directory-verify`.
 */
export const Route = createFileRoute("/api/newsletter-confirm")({
  server: { handlers: { GET: ({ request }) => newsletterConfirmPage(request) } },
})
