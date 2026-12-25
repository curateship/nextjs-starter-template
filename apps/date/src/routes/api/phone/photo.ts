import { createFileRoute } from "@tanstack/react-router"

import { photoToShare } from "@/server/dating/phone-side"
import { answerSigned } from "@/server/phone/http"
import { photoShape } from "@/server/phone/shapes"

/** The photo a `share-photo` step names, for the phone to share into the chat. */
export const Route = createFileRoute("/api/phone/photo")({
  server: {
    handlers: {
      POST: ({ request }) => answerSigned(request, photoShape, (phone, data) => photoToShare(phone, data.photo)),
    },
  },
})
