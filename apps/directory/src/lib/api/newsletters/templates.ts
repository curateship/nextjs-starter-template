import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { broadcastBlocksSchema, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { NEWSLETTER_TEMPLATE_NAME_MAX } from "@/lib/newsletters/settings"
import { adminGet, adminPost } from "@/server/guards"
import { sanitizeBlocks } from "@/server/email/broadcasts"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { startingBlocks } from "@/server/newsletters/start"
import {
  createNewsletterTemplate,
  editorChoices,
  listNewsletterTemplates,
  newsletterTemplate,
  sendTemplateTest,
  templateView,
  type NewsletterTemplateRow,
  type TemplateView,
} from "@/server/newsletters/templates"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/** Newsletter templates (Parts 11, 24 and 25). Changing, deleting and making one main are the shell's own endpoints, which work by id. */

export type { NewsletterTemplateRow, TemplateView }

const ID = z.object({ id: z.string().trim().min(1).max(36) })
const NAME = z.string().trim().min(1).max(NEWSLETTER_TEMPLATE_NAME_MAX)

const listFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<NewsletterTemplateRow[]> => listNewsletterTemplates(await workspaceIdForRequest(context.user.id)))

const loadFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(ID)
  .handler(async ({ data, context }) => newsletterTemplate(await workspaceIdForRequest(context.user.id), data.id))

/** A new template starts with a Header, an Intro and a Footer. One made from an email keeps its layout. */
const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: NAME, blocks: broadcastBlocksSchema.optional(), copy: z.boolean().optional() }))
  .handler(async ({ data, context }) =>
    createNewsletterTemplate(await workspaceIdForRequest(context.user.id), {
      name: data.name,
      copy: data.copy,
      blocks: data.blocks ? sanitizeBlocks(data.blocks) : startingBlocks(),
    })
  )

const viewFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ blocks: broadcastBlocksSchema }))
  .handler(async ({ data, context }): Promise<TemplateView> => templateView(await workspaceIdForRequest(context.user.id), sanitizeBlocks(data.blocks)))

const testFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: NAME, blocks: broadcastBlocksSchema, toEmail: z.string().trim().email().max(255) }))
  .handler(async ({ data, context }) => {
    await sendTemplateTest(await workspaceIdForRequest(context.user.id), { ...data, blocks: sanitizeBlocks(data.blocks) })
  })

/** What the editor of a draft or a template needs from the site, in one read. */
const editorFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }) => {
    const workspaceId = await workspaceIdForRequest(context.user.id)
    const [choices, { banned, businessName, address, model }] = await Promise.all([editorChoices(workspaceId), readNewsletterSettings(workspaceId)])
    return { ...choices, banned, businessName, address, model }
  })

export type NewsletterEditorChoices = Awaited<ReturnType<typeof loadNewsletterEditor>>
export type NewsletterTemplate = Awaited<ReturnType<typeof loadNewsletterTemplate>>

export function loadNewsletterTemplates() {
  return listFn()
}
export function loadNewsletterTemplate(id: string) {
  return loadFn({ data: { id } })
}
export function addNewsletterTemplate(input: { name: string; blocks?: BroadcastBlock[]; copy?: boolean }) {
  return createFn({ data: input })
}
/** What a draft written today would hold, without the AI. */
export function loadTemplateView(blocks: BroadcastBlock[]) {
  return viewFn({ data: { blocks } })
}
export function sendNewsletterTemplateTest(input: { name: string; blocks: BroadcastBlock[]; toEmail: string }) {
  return testFn({ data: input })
}
export function loadNewsletterEditor() {
  return editorFn()
}
