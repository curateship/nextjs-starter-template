import { createFileRoute } from "@tanstack/react-router"

import { handleUnsubscribeRequest } from "@/server/email/unsubscribe"

/**
 * The unsubscribe link at the bottom of every newsletter.
 *
 * GET is somebody clicking it, and only asks: the page has one Unsubscribe
 * button, because email scanners open every link in a message before anybody
 * reads it. POST is that button, its "Subscribe again" afterwards, or the inbox
 * doing it for them: Gmail and Outlook show their own "Unsubscribe" button next
 * to the sender and press this themselves, which is what the
 * `List-Unsubscribe-Post` header on each message asks for.
 *
 * Neither is signed in and neither is checked for origin; the signature carried
 * in the address is what stands in for both. See `server/email/unsubscribe.ts`.
 */
export const Route = createFileRoute("/unsubscribe")({
  server: {
    handlers: {
      GET: ({ request }) => handleUnsubscribeRequest(request),
      POST: ({ request }) => handleUnsubscribeRequest(request),
    },
  },
})
