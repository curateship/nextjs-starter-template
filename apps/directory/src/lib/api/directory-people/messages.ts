import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { OWNER_MESSAGE_MAX, OWNER_MESSAGE_NAME_MAX } from "@/lib/directory/field-lengths"
import { PERSON_MESSAGES_CLOSED } from "@/lib/directory/owner-message-sentences"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { enforceHumanCheck } from "@/server/auth/turnstile"
import { cleanOwnerMessageInput, countOwnerMessageAttempt } from "@/server/directory/owner-messages"
import { sendPersonMessage, setTakesMessages } from "@/server/directory-people/messages"
import { siteWithPeople } from "@/server/directory-people/visitor-site"
import { userPost } from "@/server/guards"

/**
 * "Message Anna" on a person's page (task people/01, Part 54): the door in
 * `lib/api/directory/owner-messages.ts` with a person in place of a listing.
 * It is written down in `src/app/open-endpoints.ts` with its reason, and the
 * person's address is never in an answer.
 */
const messagePersonFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      personId: z.string().min(1).max(36),
      name: z.string().max(OWNER_MESSAGE_NAME_MAX),
      email: z.string().max(255),
      message: z.string().max(OWNER_MESSAGE_MAX),
      humanCheckToken: z.string().max(4096).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: true }> => {
    requireAppOrigin()
    await enforceHumanCheck(data.humanCheckToken)
    const open = await siteWithPeople()
    if (!open) throw new Error(PERSON_MESSAGES_CLOSED)
    // Before any counting, so an empty box does not cost one of the visitor's tries.
    const input = cleanOwnerMessageInput(data)
    await countOwnerMessageAttempt(open.site.id, requestIp(), input.email, { personId: data.personId })
    await sendPersonMessage(open.site, data.personId, input)
    return { sent: true }
  })

/** Passes a visitor's message on to the person by email. */
export function messagePerson(input: {
  personId: string
  name: string
  email: string
  message: string
  humanCheckToken?: string
}) {
  return messagePersonFn({ data: input })
}

const takesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ claimId: z.string().min(1).max(36), on: z.boolean() }))
  .handler(({ data, context }) => setTakesMessages(context.user.id, data.claimId, data.on))

/** Their own switch on the business dashboard, which counts at once. */
export function saveTakesMessages(claimId: string, on: boolean) {
  return takesFn({ data: { claimId, on } })
}
