import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { requireAppOrigin } from "@/server/auth/origin"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { enforceHumanCheck } from "@/server/auth/turnstile"
import { visitorSite } from "@/server/directory/public"
import {
  createNewsletterSignUp,
  newsletterCanSend,
  sendNewsletterConfirmation,
} from "@/server/newsletter/sign-ups"

import { createErrorMessage } from "../error-message"

/**
 * The newsletter box's one door, open to anybody and written down in
 * `src/app/open-endpoints.ts`. The site is the one whose address was visited,
 * the request must come from the site's own pages, and it is limited per site
 * and per address, because it sends email to whatever address was typed.
 */
export const getNewsletterErrorMessage = createErrorMessage(
  {
    RATE_LIMITED: "That is a lot of tries in a short time. Please wait a few minutes and try again.",
    HUMAN_CHECK_FAILED: "We could not check that you are a person. Please try again.",
    "That does not look like an email address.": "That does not look like an email address.",
  },
  "That could not be sent. Please try again."
)

const signUpFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      email: z.string().min(3).max(255),
      /** Where the box was: "Post: Best patios". */
      source: z.string().max(255),
      humanCheckToken: z.string().max(4096).optional(),
    })
  )
  .handler(async ({ data }): Promise<{ sent: true }> => {
    requireAppOrigin()
    const site = await visitorSite()
    if (!site || !(await newsletterCanSend(site.id))) throw new Error("This site has no newsletter.")
    await enforceHumanCheck(data.humanCheckToken)
    await enforceRateLimit(`newsletter:${site.id}`, { maxAttempts: 60, windowSeconds: 60 * 60 })
    await enforceRateLimit(`newsletter-email:${site.id}:${data.email.trim().toLowerCase()}`, {
      maxAttempts: 3,
      windowSeconds: 60 * 60,
    })
    await sendNewsletterConfirmation(site, await createNewsletterSignUp(site.id, data))
    // The same answer for every address, so nobody can learn who is on the list.
    return { sent: true }
  })

export function joinNewsletter(input: { email: string; source: string; humanCheckToken?: string }) {
  return signUpFn({ data: input })
}
