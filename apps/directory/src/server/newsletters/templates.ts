import { eq, max } from "drizzle-orm"

import { parseStoredBlocks, type BroadcastBlock } from "@/lib/broadcasts/blocks"
import { copyName } from "@/lib/directory/copy-name"
import { emptiedContent, isNewsletterBlock, isPlaceBlock, NEWSLETTER_AREA, newsletterBlocksOf, readPlacesContent, type PlaceBlock } from "@/lib/newsletters/block-types"
import { liveNarrowing, lostText, type NarrowOptions } from "@/lib/newsletters/narrow-options"
import { issueDates } from "@/lib/newsletters/windows"
import type { AppEmailBlockContent } from "@/lib/broadcasts/blocks"
import { NEWSLETTER_TEMPLATE_NAME_MAX } from "@/lib/newsletters/settings"
import { db, type CustomShellDb } from "@/server/db"
import { sendTestCopy } from "@/server/email/broadcast-send"
import { createWorkspaceTemplate, getWorkspaceTemplate, listWorkspaceTemplates, setDefaultWorkspaceTemplate } from "@/server/email/broadcasts"
import { siteContext } from "@/server/newsletters/context"
import { fillBlocks, withoutEmptyBlocks } from "@/server/newsletters/fill"
import { lastSentIssues } from "@/server/newsletters/issues"
import { readNarrowOptions } from "@/server/newsletters/narrow-options"
import { newsletterDrafts } from "@/server/newsletters/schema"
import { readNewsletterSettings } from "@/server/newsletters/settings"
import { openBlocks } from "@/server/newsletters/sources"

/** Newsletter templates (task newsletters/01, Parts 11, 24 and 25). The CRM's own are never among them. */

export async function listNewsletterTemplates(workspaceId: string, database: CustomShellDb = db) {
  const [templates, used] = await Promise.all([
    listWorkspaceTemplates(workspaceId, database, NEWSLETTER_AREA),
    database
      .select({ id: newsletterDrafts.templateId, at: max(newsletterDrafts.writtenAt) })
      .from(newsletterDrafts)
      .where(eq(newsletterDrafts.workspaceId, workspaceId))
      .groupBy(newsletterDrafts.templateId),
  ])
  const lastUsed = new Map(used.map((row) => [row.id, row.at]))
  return templates
    .map((template) => ({
      id: template.id,
      name: template.name,
      isMain: template.isDefault,
      blocks: parseStoredBlocks(template.blocks).length,
      lastUsedAt: lastUsed.get(template.id) ?? null,
      updatedAt: template.updatedAt,
    }))
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name))
}

export type NewsletterTemplateRow = Awaited<ReturnType<typeof listNewsletterTemplates>>[number]

export async function newsletterTemplate(workspaceId: string, templateId: string, database: CustomShellDb = db) {
  const template = await getWorkspaceTemplate(workspaceId, templateId, database)
  if (!template || template.appArea !== NEWSLETTER_AREA) throw new Error("TEMPLATE_NOT_FOUND")
  return { id: template.id, name: template.name, isMain: template.isDefault, blocks: parseStoredBlocks(template.blocks), updatedAt: template.updatedAt }
}

/** The layout and settings of an email, with everything a draft filled in taken out. */
export const emptied = (blocks: BroadcastBlock[]): BroadcastBlock[] =>
  blocks.map((block) => (block.kind === "app" && isNewsletterBlock(block.appKind) ? { ...block, content: emptiedContent(block.appKind, block.content) } : block))

/** A new template. A site with no main one gets this as its main. A `copy` is named after the one it is of, which `name` is. */
export async function createNewsletterTemplate(
  workspaceId: string,
  input: { name: string; blocks: BroadcastBlock[]; copy?: boolean },
  database: CustomShellDb = db
) {
  return database.transaction(async (tx) => {
    const others = await listWorkspaceTemplates(workspaceId, tx, NEWSLETTER_AREA)
    const name = input.copy ? copyName(input.name, NEWSLETTER_TEMPLATE_NAME_MAX, others.map((template) => template.name)) : input.name
    const { id } = await createWorkspaceTemplate(workspaceId, { name, blocks: emptied(input.blocks), appArea: NEWSLETTER_AREA }, tx)
    if (!others.some((template) => template.isDefault)) await setDefaultWorkspaceTemplate(workspaceId, id, true, tx)
    return { id }
  })
}

/** What a draft written today would hold, block by block, without the AI (Part 24). */
export type TemplateView = Record<
  string,
  {
    content: AppEmailBlockContent
    /** Its page is off or for members only, so drafts leave it out (Part 12). */
    switchedOff: boolean
    /** What it was limited to and was deleted since (Part 15). */
    lost: string[]
  }
>

async function filledToday(workspaceId: string, blocks: BroadcastBlock[], database: CustomShellDb) {
  const context = await siteContext(workspaceId, database)
  const [{ neverRepeat }, [last]] = await Promise.all([readNewsletterSettings(workspaceId, database), lastSentIssues(workspaceId, 1, database)])
  const filled = await fillBlocks(blocks, issueDates(context.at, context.timeZone, last?.writtenAt ?? null), neverRepeat, context)
  return { context, blocks: filled.blocks }
}

export async function templateView(workspaceId: string, blocks: BroadcastBlock[], database: CustomShellDb = db): Promise<TemplateView> {
  const filled = await filledToday(workspaceId, blocks, database)
  const [open, options] = await Promise.all([openBlocks(workspaceId, database), readNarrowOptions(filled.context)])
  return Object.fromEntries(
    newsletterBlocksOf(filled.blocks).map(({ id, kind, content }) => [
      id,
      {
        content,
        switchedOff: isPlaceBlock(kind) && !open.has(kind),
        lost: isPlaceBlock(kind) ? liveNarrowing(kind, readPlacesContent(kind, content), options).lost.map(lostText) : [],
      },
    ])
  )
}

/** A test of a template mails the same view, with no Intro, because the AI writes that with each draft. */
export async function sendTemplateTest(workspaceId: string, input: { name: string; blocks: BroadcastBlock[]; toEmail: string }, database: CustomShellDb = db) {
  const { blocks } = await filledToday(workspaceId, input.blocks, database)
  return sendTestCopy(workspaceId, { blocks: withoutEmptyBlocks(blocks), subject: input.name, preheader: "", fromName: null }, input.toEmail, database)
}

/** What the template editor offers: the blocks whose page is open, and what each can be limited to. */
export async function editorChoices(workspaceId: string, database: CustomShellDb = db): Promise<{ open: PlaceBlock[]; narrow: NarrowOptions; siteName: string }> {
  const context = await siteContext(workspaceId, database)
  const [open, narrow] = await Promise.all([openBlocks(workspaceId, database), readNarrowOptions(context)])
  return { open: [...open], narrow, siteName: context.site.name }
}
