import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { BOX_PLACES, NEWSLETTER_LIMITS, PROMPT_KEYS, type NewsletterSettings, type NewsletterSettingsPatch } from "@/lib/newsletters/settings"
import { db } from "@/server/db"
import { adminGet, adminPost } from "@/server/guards"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { monthSpend } from "@/server/newsletters/ai-spend"
import { builtBoxLine } from "@/server/newsletters/boxes"
import { readNewsletterSettings, saveNewsletterSettings } from "@/server/newsletters/settings"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** Settings → Newsletters (Part 10). Admin only, and for the site the admin has open. */

type NewsletterSettingsRead = {
  settings: NewsletterSettings
  /** What the AI cost this month so far, in cents. */
  spentCents: number
  /** The line every box with no words of its own shows. */
  builtLine: string
  /** False while the site has no email sending, when no box shows. */
  canSend: boolean
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<NewsletterSettingsRead> => {
    const id = await workspaceIdForRequest(context.user.id)
    const [settings, spentCents, builtLine, canSend] = await Promise.all([readNewsletterSettings(id), monthSpend(id, db), builtBoxLine(id), newsletterCanSend(id)])
    return { settings, spentCents, builtLine, canSend }
  })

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

export function loadNewsletterSettings() {
  return loadFn()
}
/** Saves the parts that changed. */
export function saveNewsletterSettingsPart(patch: NewsletterSettingsPatch) {
  return saveFn({ data: patch })
}
