import { MailPlusIcon } from "lucide-react"
import { z } from "zod"

import { defineNode } from "@/lib/automations/node-descriptor"

/**
 * The Write newsletter draft step (task newsletters/01, Part 29). What it does is
 * `server/newsletters/write-newsletter-step.ts`; this is how it draws and what a
 * valid setting is, and the browser reads it.
 *
 * **It only ever writes a draft.** No setting changes that. The day and the time
 * belong to the flow it is in, and sending is an admin's own click.
 */

export const WRITE_NEWSLETTER_KIND = "writeNewsletterDraft"

/** The template's id, or "" for the main one. */
export const readWriteNewsletterTemplate = (settings: Record<string, unknown>): string =>
  typeof settings.templateId === "string" ? settings.templateId.trim() : ""

export const writeNewsletterNode = defineNode({
  kind: WRITE_NEWSLETTER_KIND,
  palette: { key: "step-write-newsletter", group: "Actions", description: "Write a newsletter draft from the site, for you to review and send" },
  createSettings: () => ({ templateId: "" }),
  settingsSchema: z.object({ templateId: z.string().trim().max(36) }),
  name: () => "Write newsletter draft",
  description: (settings) => (readWriteNewsletterTemplate(settings) ? "Writes a draft from the template picked here." : "Writes a draft from the main template."),
  icon: MailPlusIcon,
  outputPorts: [{ id: "then", label: "Then" }],
  hasInput: true,
  connectionError: () => null,
  fields: () => import("@/components/newsletters/write-newsletter-panel"),
})
