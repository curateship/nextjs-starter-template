import { createFileRoute } from "@tanstack/react-router"

import { heard } from "@/server/dating/phone-side"
import { answerSigned } from "@/server/phone/http"
import { heardShape } from "@/server/phone/shapes"

/** Somebody wrote in a chat app, as its notification on the phone says. */
export const Route = createFileRoute("/api/phone/heard")({
  server: {
    handlers: {
      POST: ({ request }) => answerSigned(request, heardShape, (phone, data) => heard(phone, data)),
    },
  },
})
