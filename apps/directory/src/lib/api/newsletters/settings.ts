import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { BOX_PLACES, NEWSLETTER_LIMITS, PROMPT_KEYS, type NewsletterSettings, type NewsletterSettingsPatch } from "@/lib/newsletters/settings"
import { adminPost } from "@/server/guards"
import { saveNewsletterSettings } from "@/server/newsletters/settings"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** The Newsletters dashboard's own settings, in its left ⋮ (Part 10). Admin only, and for the site the admin has open. */

const PROMPT = z.string().max(NEWSLETTER_LIMITS.prompt)
const BOX = z.object({ on: z.boolean(), heading: z.string().max(NEWSLETTER_LIMITS.heading), line: z.string().max(NEWSLETTER_LIMITS.line) }).partial()

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z
      .object({
        model: z.string().max(200),
        prompts: z.partialRecord(z.enum(PROMPT_KEYS), PROMPT),
        banned: z.array(z.string().max(NEWSLETTER_LIMITS.word)).max(NEWSLETTER_LIMITS.words),
        cap: z.number().min(0).max(NEWSLETTER_LIMITS.cap).nullable(),
        neverRepeat: z.number().int().min(0).max(NEWSLETTER_LIMITS.neverRepeat),
        businessName: z.string().max(NEWSLETTER_LIMITS.businessName),
        address: z.string().max(NEWSLETTER_LIMITS.address),
        boxes: z.partialRecord(z.enum(BOX_PLACES), BOX),
      })
      .partial()
  )
  .handler(async ({ data, context }): Promise<NewsletterSettings> => saveNewsletterSettings(await workspaceIdForRequest(context.user.id), data))

/** Saves the parts that changed. */
export function saveNewsletterSettingsPart(patch: NewsletterSettingsPatch) {
  return saveFn({ data: patch })
}
