import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { answerTip, findTip, type TipAnswer, type TrackerTip } from "@/server/city-tracker/tips"
import { emailedAnswer } from "@/server/directory-people/answer-email"
import { adminGet, adminPost } from "@/server/guards"
import { ringBell } from "@/server/my-dashboard/notices"
import { readerSiteUrl } from "@/server/posts/own-links"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { TipAnswer, TrackerTip }

/** The admin's side of Send a tip (task city-tracker/01, Part 12). The public form's doors are in `tips.ts`. */

const id = z.string().min(1).max(36)

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => findTip(await workspaceIdForRequest(context.user.id), data.id))

export function loadTip(tipId: string) {
  return loadFn({ data: { id: tipId } })
}

const answerFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id,
      answer: z.discriminatedUnion("kind", [
        z.object({ kind: z.literal("draft"), usePhoto: z.boolean() }),
        z.object({ kind: z.literal("add"), placeId: id, usePhoto: z.boolean() }),
        z.object({ kind: z.literal("reject"), note: z.string().max(500) }),
      ]),
    })
  )
  .handler(async ({ data, context }): Promise<{ emailed: boolean; placeId: string | null }> => {
    const site = await workspaceIdForRequest(context.user.id)
    const { contactEmail, name, used, note, placeId } = await answerTip(site, data.id, data.answer, context.user.id)
    await ringBell({
      siteId: site,
      to: { email: contactEmail },
      text: used ? `Your tip about ${name} was used` : `Your tip about ${name} was not used`,
      href: "/my/sent",
    })
    return {
      placeId,
      emailed: await emailedAnswer({
        workspaceId: site,
        to: contactEmail,
        subject: `Your tip about ${name}`,
        lines: used
          ? [`Thank you. We used what you sent about ${name}.`]
          : [`Thank you for writing in about ${name}. We are not using this one.`, ...(note ? [note] : [])],
        action: used ? { label: "Open City tracker", url: `${await readerSiteUrl(site)}/city-tracker` } : undefined,
      }),
    }
  })

/** `placeId` is the draft it became or the place it was added to. */
export function decideTip(tipId: string, answer: TipAnswer) {
  return answerFn({ data: { id: tipId, answer } })
}
