import { and, desc, eq, ilike, inArray, isNull, ne, sql } from "drizzle-orm"
import sanitizeHtml from "sanitize-html"

import {
  createStarterBlocks,
  parseStoredBlocks,
  safeLinkUrl,
  type BroadcastAudienceFilter,
  type BroadcastBlock,
} from "@/lib/broadcasts/blocks"
import { validateDripConfig, type DripConfig } from "@/lib/broadcasts/drip"
import { renderBroadcastEmailHtml } from "@/lib/broadcasts/render"
import { appEmailBlock } from "@/server/app-options"
import { db, type CustomShellDb } from "@/server/db"
import { emailBrandName } from "@/server/email/branding"
import { getDripDefaults } from "@/server/email/settings"
import {
  customShellBroadcastTemplates,
  customShellBroadcasts,
  type CustomShellBroadcast,
  type CustomShellBroadcastTemplate,
} from "@/server/schema"
import { now, uuid } from "@/server/auth/security"

/** The statuses whose content can still be changed. */
const EDITABLE_BROADCAST_STATUSES = [
  "draft",
  "scheduled",
  "paused",
] as const

const RICH_TEXT_SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "h1",
    "h2",
    "h3",
    "h4",
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "a",
    "ul",
    "ol",
    "li",
    "blockquote",
    "img",
    "code",
    "pre",
  ],
  allowedAttributes: {
    a: ["href"],
    img: ["src", "alt", "width", "height"],
  },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
}

/**
 * Rich text comes from the in-app editor, but it is stored and later mailed out
 * word for word — so it is cleaned on the way *in*. Cleaning on the way out
 * would leave unsafe markup sitting in the database waiting for the one code
 * path that forgot to clean it.
 */
export function sanitizeBlocks(blocks: BroadcastBlock[]): BroadcastBlock[] {
  return blocks.map((block) => {
    if (block.kind === "richText") {
      return {
        ...block,
        content: {
          ...block.content,
          htmlContent: sanitizeHtml(
            block.content.htmlContent,
            RICH_TEXT_SANITIZE_OPTIONS
          ),
        },
      }
    }

    // A button's address goes through the same three schemes the rich-text
    // links do. Anything else is dropped rather than stored: this HTML is
    // handed straight to the browser to draw the editor's preview, so a saved
    // `javascript:` address would be a live link for the next admin who opened
    // it. Emptied, not rejected — the box goes blank, which says it was not
    // taken, and the send refuses a button with no address.
    if (block.kind === "button" && block.content.url) {
      return {
        ...block,
        content: { ...block.content, url: safeLinkUrl(block.content.url) },
      }
    }

    // An app's block is cleaned by the app that made it. One whose app has
    // stopped offering it is kept as it is: nothing draws it or mails it.
    if (block.kind === "app") {
      const app = appEmailBlock(block.appKind)
      return app ? { ...block, content: app.clean(block.content) } : block
    }

    return block
  })
}

/** A broadcast or a template as email HTML, the app's own blocks included. */
export function renderBroadcastHtml(
  blocks: BroadcastBlock[],
  options: { preheader: string; appName: string }
) {
  return renderBroadcastEmailHtml(blocks, {
    ...options,
    renderAppBlock: (block, context) =>
      appEmailBlock(block.appKind)?.html(block.content, context) ?? "",
  })
}

/**
 * The CRM Broadcasts tab's pills, and which statuses each holds. Sent takes a
 * send still going or paused too: it has left, and the row's badge says which.
 */
export const BROADCAST_STATUS_GROUPS = {
  drafts: ["draft"],
  scheduled: ["scheduled"],
  sent: ["sending", "paused", "sent"],
} as const
export type BroadcastStatusGroup = keyof typeof BROADCAST_STATUS_GROUPS

/** The CRM's broadcasts. An app's own (`app_area`) are listed by the app. */
export async function listWorkspaceBroadcasts(
  workspaceId: string,
  options: {
    search?: string
    limit?: number
    offset?: number
    /** Only one pill's newsletters. Every status when unsaid. */
    group?: BroadcastStatusGroup
  } = {},
  database: CustomShellDb = db
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 200)
  const offset = Math.max(options.offset ?? 0, 0)
  const search = options.search?.trim()

  const filters = [
    eq(customShellBroadcasts.workspaceId, workspaceId),
    isNull(customShellBroadcasts.appArea),
  ]
  if (options.group) {
    filters.push(
      inArray(customShellBroadcasts.status, [...BROADCAST_STATUS_GROUPS[options.group]])
    )
  }
  if (search) filters.push(ilike(customShellBroadcasts.subject, `%${search}%`))
  const where = and(...filters)

  const [rows, [countRow]] = await Promise.all([
    database
      .select()
      .from(customShellBroadcasts)
      .where(where)
      .orderBy(...broadcastOrder(options.group), desc(customShellBroadcasts.id))
      .limit(limit)
      .offset(offset),
    database
      .select({ total: sql<number>`count(*)::int` })
      .from(customShellBroadcasts)
      .where(where),
  ])

  return { broadcasts: rows, total: countRow?.total ?? 0 }
}

/**
 * Each pill in the order of the date its rows show: Drafts by last change,
 * Scheduled soonest first, Sent newest sent first. Every status together
 * goes by the same date the row shows, sent, then planned, then changed.
 */
function broadcastOrder(group: BroadcastStatusGroup | undefined) {
  const { sentAt, scheduledAt, updatedAt } = customShellBroadcasts
  if (group === "drafts") return [desc(updatedAt)]
  if (group === "scheduled") return [sql`${scheduledAt} asc nulls last`]
  if (group === "sent") return [sql`coalesce(${sentAt}, ${updatedAt}) desc`]
  return [sql`coalesce(${sentAt}, ${scheduledAt}, ${updatedAt}) desc`]
}

/** How many newsletters each Broadcasts pill holds, in one pass. */
export async function countBroadcastGroups(
  workspaceId: string,
  database: CustomShellDb = db
): Promise<Record<BroadcastStatusGroup, number>> {
  const rows = await database
    .select({
      status: customShellBroadcasts.status,
      total: sql<number>`count(*)::int`,
    })
    .from(customShellBroadcasts)
    .where(
      and(
        eq(customShellBroadcasts.workspaceId, workspaceId),
        isNull(customShellBroadcasts.appArea)
      )
    )
    .groupBy(customShellBroadcasts.status)
  const counts: Record<BroadcastStatusGroup, number> = { drafts: 0, scheduled: 0, sent: 0 }
  for (const row of rows) {
    for (const [group, statuses] of Object.entries(BROADCAST_STATUS_GROUPS)) {
      if ((statuses as readonly string[]).includes(row.status)) {
        counts[group as BroadcastStatusGroup] += Number(row.total)
      }
    }
  }
  return counts
}

export async function getWorkspaceBroadcast(
  workspaceId: string,
  broadcastId: string,
  database: CustomShellDb = db
) {
  const [row] = await database
    .select()
    .from(customShellBroadcasts)
    .where(
      and(
        eq(customShellBroadcasts.workspaceId, workspaceId),
        eq(customShellBroadcasts.id, broadcastId)
      )
    )
    .limit(1)
  return row ?? null
}

/**
 * A new broadcast, from the template picked when it was made (Tyler,
 * 13 Dec 2026: "when I add a new broadcast I should be able to choose a
 * template"). `templateId` left out means the workspace's default template,
 * or the header / text / footer starter blocks when there is none; `null`
 * means the starter blocks. Never a blank sheet: an empty email is the one
 * thing nobody wants to start with.
 *
 * The text typed is its subject. A broadcast has nothing else to call it
 * by (Tyler, 13 Dec 2026: "there is no such thing as broadcast name. only
 * subject").
 *
 * An app making an email of its own names its `appArea`, and may hand over
 * the finished `blocks` in place of a template.
 */
export async function createWorkspaceBroadcast(
  workspaceId: string,
  input: {
    subject: string
    templateId?: string | null
    appArea?: string
    blocks?: BroadcastBlock[]
  },
  database: CustomShellDb = db
): Promise<CustomShellBroadcast> {
  const appArea = input.appArea ?? null
  const template =
    input.templateId === null || input.blocks
      ? null
      : input.templateId === undefined
        ? await findDefaultTemplate(workspaceId, appArea, database)
        : await getWorkspaceTemplate(workspaceId, input.templateId, database)
  // A template picked by id that is not this workspace's (deleted since the
  // list was read, or never its own) is said, not swapped for another. One
  // from another area holds blocks this email has no use for.
  if (input.templateId && template?.appArea !== appArea) {
    throw new Error("TEMPLATE_NOT_FOUND")
  }

  const startBlocks = input.blocks
    ? sanitizeBlocks(input.blocks)
    : template
      ? parseStoredBlocks(template.blocks)
      : []
  const blocks = startBlocks.length > 0 ? startBlocks : createStarterBlocks()

  // Copied onto the newsletter rather than read from the settings at send time,
  // so changing the workspace default later cannot quietly re-pace a newsletter
  // somebody already reviewed.
  const dripConfig = await getDripDefaults(workspaceId, database)

  const subject = input.subject.trim().slice(0, 255)
  const timestamp = now()
  const [created] = await database
    .insert(customShellBroadcasts)
    .values({
      id: uuid(),
      workspaceId,
      appArea,
      subject,
      blocks,
      dripConfig,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()

  if (!created) throw new Error("CREATE_FAILED")
  return created
}

export async function updateWorkspaceBroadcast(
  workspaceId: string,
  input: {
    id: string
    subject?: string
    preheader?: string
    fromName?: string | null
    blocks?: BroadcastBlock[]
    audienceFilter?: BroadcastAudienceFilter
    dripConfig?: DripConfig
  },
  database: CustomShellDb = db
): Promise<CustomShellBroadcast | null> {
  const existing = await getWorkspaceBroadcast(workspaceId, input.id, database)
  if (!existing) return null
  // Everything here goes into the email, so it is fixed once it is sending
  // or sent.
  if (
    !EDITABLE_BROADCAST_STATUSES.includes(
      existing.status as (typeof EDITABLE_BROADCAST_STATUSES)[number]
    )
  ) {
    throw new Error(existing.status === "sending" ? "SENDING" : "ALREADY_SENT")
  }

  const values: Partial<typeof customShellBroadcasts.$inferInsert> = {
    updatedAt: now(),
  }
  if (input.subject !== undefined) values.subject = input.subject
  if (input.preheader !== undefined) values.preheader = input.preheader
  if (input.fromName !== undefined) {
    values.fromName = input.fromName?.trim() || null
  }
  if (input.blocks !== undefined) values.blocks = sanitizeBlocks(input.blocks)
  if (input.audienceFilter !== undefined) {
    values.audienceFilter = input.audienceFilter
  }
  if (input.dripConfig !== undefined) {
    const invalid = validateDripConfig(input.dripConfig)
    if (invalid) throw new Error("DRIP_SETTINGS_INVALID")
    values.dripConfig = input.dripConfig
  }

  // Keep the sendable HTML in step with content edits, so a paused broadcast
  // that gets resumed sends what the preview was showing rather than what it
  // looked like when the send first started.
  if (input.blocks !== undefined || input.preheader !== undefined) {
    const blocks =
      input.blocks !== undefined
        ? (values.blocks as BroadcastBlock[])
        : parseStoredBlocks(existing.blocks)
    values.renderedHtml = renderBroadcastHtml(blocks, {
      preheader: input.preheader ?? existing.preheader,
      appName: await emailBrandName(workspaceId, database),
    })
  }

  const [updated] = await database
    .update(customShellBroadcasts)
    .set(values)
    .where(
      and(
        eq(customShellBroadcasts.workspaceId, workspaceId),
        eq(customShellBroadcasts.id, input.id)
      )
    )
    .returning()

  return updated ?? null
}

export async function duplicateWorkspaceBroadcast(
  workspaceId: string,
  broadcastId: string,
  database: CustomShellDb = db
): Promise<CustomShellBroadcast | null> {
  const existing = await getWorkspaceBroadcast(
    workspaceId,
    broadcastId,
    database
  )
  if (!existing) return null

  const timestamp = now()
  const [created] = await database
    .insert(customShellBroadcasts)
    .values({
      id: uuid(),
      workspaceId,
      appArea: existing.appArea,
      // The same subject, word for word: it is what gets sent, so a
      // "(copy)" on it would go out to every reader.
      subject: existing.subject,
      preheader: existing.preheader,
      fromName: existing.fromName,
      blocks: existing.blocks,
      renderedHtml: existing.renderedHtml,
      audienceFilter: existing.audienceFilter,
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()

  return created ?? null
}

export async function deleteWorkspaceBroadcasts(
  workspaceId: string,
  broadcastIds: string[],
  database: CustomShellDb = db
) {
  if (broadcastIds.length === 0) return 0
  const deleted = await database
    .delete(customShellBroadcasts)
    .where(
      and(
        eq(customShellBroadcasts.workspaceId, workspaceId),
        inArray(customShellBroadcasts.id, broadcastIds)
      )
    )
    .returning({ id: customShellBroadcasts.id })
  return deleted.length
}

/** The templates of one area: the CRM's own for null, else the app's. */
function inTemplateArea(workspaceId: string, appArea: string | null) {
  return and(
    eq(customShellBroadcastTemplates.workspaceId, workspaceId),
    appArea === null
      ? isNull(customShellBroadcastTemplates.appArea)
      : eq(customShellBroadcastTemplates.appArea, appArea)
  )
}

/** The CRM's templates, or the ones of the app area named. */
export async function listWorkspaceTemplates(
  workspaceId: string,
  database: CustomShellDb = db,
  appArea: string | null = null
): Promise<CustomShellBroadcastTemplate[]> {
  const rows = await database
    .select()
    .from(customShellBroadcastTemplates)
    .where(inTemplateArea(workspaceId, appArea))
    .orderBy(desc(customShellBroadcastTemplates.updatedAt))

  // The default one first, then most recently touched.
  return rows.sort((a, b) =>
    a.isDefault === b.isDefault ? 0 : a.isDefault ? -1 : 1
  )
}

export async function getWorkspaceTemplate(
  workspaceId: string,
  templateId: string,
  database: CustomShellDb = db
): Promise<CustomShellBroadcastTemplate | null> {
  const [row] = await database
    .select()
    .from(customShellBroadcastTemplates)
    .where(
      and(
        eq(customShellBroadcastTemplates.workspaceId, workspaceId),
        eq(customShellBroadcastTemplates.id, templateId)
      )
    )
    .limit(1)
  return row ?? null
}

async function findDefaultTemplate(
  workspaceId: string,
  appArea: string | null,
  database: CustomShellDb
): Promise<CustomShellBroadcastTemplate | null> {
  const [row] = await database
    .select()
    .from(customShellBroadcastTemplates)
    .where(
      and(
        inTemplateArea(workspaceId, appArea),
        eq(customShellBroadcastTemplates.isDefault, true)
      )
    )
    .limit(1)
  return row ?? null
}

/**
 * Two templates of one area may not share a name, case ignored: New broadcast
 * lists them by name, and two "Weekly update"s there can't be told apart.
 */
async function refuseTakenTemplateName(
  workspaceId: string,
  appArea: string | null,
  name: string,
  exceptId: string | null,
  database: CustomShellDb
) {
  const [taken] = await database
    .select({ id: customShellBroadcastTemplates.id })
    .from(customShellBroadcastTemplates)
    .where(
      and(
        inTemplateArea(workspaceId, appArea),
        sql`lower(${customShellBroadcastTemplates.name}) = ${name.toLowerCase()}`,
        exceptId ? ne(customShellBroadcastTemplates.id, exceptId) : undefined
      )
    )
    .limit(1)
  if (taken) throw new Error("TEMPLATE_NAME_TAKEN")
}

/**
 * A template made from a broadcast's blocks (Save template), or from the
 * starter blocks when none are given (New template in the Templates view).
 */
export async function createWorkspaceTemplate(
  workspaceId: string,
  input: { name: string; blocks?: BroadcastBlock[]; appArea?: string },
  database: CustomShellDb = db
): Promise<CustomShellBroadcastTemplate> {
  const name = input.name.trim().slice(0, 255)
  const appArea = input.appArea ?? null
  await refuseTakenTemplateName(workspaceId, appArea, name, null, database)
  const timestamp = now()
  const [created] = await database
    .insert(customShellBroadcastTemplates)
    .values({
      id: uuid(),
      workspaceId,
      appArea,
      name,
      blocks: input.blocks ? sanitizeBlocks(input.blocks) : createStarterBlocks(),
      createdAt: timestamp,
      updatedAt: timestamp,
    })
    .returning()

  if (!created) throw new Error("CREATE_FAILED")
  return created
}

/**
 * A template's name or blocks, changed where it is open (Tyler, 13 Dec 2026:
 * "Im not able to edit the template"). Broadcasts already started from it
 * keep their own copy of the blocks.
 */
export async function updateWorkspaceTemplate(
  workspaceId: string,
  input: { id: string; name?: string; blocks?: BroadcastBlock[] },
  database: CustomShellDb = db
): Promise<CustomShellBroadcastTemplate | null> {
  const values: Partial<typeof customShellBroadcastTemplates.$inferInsert> = {
    updatedAt: now(),
  }
  if (input.name !== undefined) {
    const template = await getWorkspaceTemplate(workspaceId, input.id, database)
    if (!template) return null
    values.name = input.name.trim().slice(0, 255)
    await refuseTakenTemplateName(workspaceId, template.appArea, values.name, input.id, database)
  }
  if (input.blocks !== undefined) values.blocks = sanitizeBlocks(input.blocks)

  const [updated] = await database
    .update(customShellBroadcastTemplates)
    .set(values)
    .where(
      and(
        eq(customShellBroadcastTemplates.workspaceId, workspaceId),
        eq(customShellBroadcastTemplates.id, input.id)
      )
    )
    .returning()
  return updated ?? null
}

/**
 * Marks one template as the one its area's new emails start from. In a transaction,
 * because clearing the old default and setting the new one have to land
 * together — the unique index refuses two defaults, so a half-applied change
 * would fail outright.
 */
export async function setDefaultWorkspaceTemplate(
  workspaceId: string,
  templateId: string,
  isDefault: boolean,
  database: CustomShellDb = db
): Promise<CustomShellBroadcastTemplate | null> {
  return database.transaction(async (tx) => {
    const [template] = await tx
      .select()
      .from(customShellBroadcastTemplates)
      .where(
        and(
          eq(customShellBroadcastTemplates.workspaceId, workspaceId),
          eq(customShellBroadcastTemplates.id, templateId)
        )
      )
      .limit(1)
    if (!template) return null

    const timestamp = now()
    if (isDefault) {
      await tx
        .update(customShellBroadcastTemplates)
        .set({ isDefault: false, updatedAt: timestamp })
        .where(
          and(
            inTemplateArea(workspaceId, template.appArea),
            eq(customShellBroadcastTemplates.isDefault, true)
          )
        )
    }

    const [updated] = await tx
      .update(customShellBroadcastTemplates)
      .set({ isDefault, updatedAt: timestamp })
      .where(eq(customShellBroadcastTemplates.id, templateId))
      .returning()

    return updated ?? null
  })
}

export async function deleteWorkspaceTemplates(
  workspaceId: string,
  templateIds: string[],
  database: CustomShellDb = db
) {
  if (templateIds.length === 0) return 0
  const deleted = await database
    .delete(customShellBroadcastTemplates)
    .where(
      and(
        eq(customShellBroadcastTemplates.workspaceId, workspaceId),
        inArray(customShellBroadcastTemplates.id, templateIds)
      )
    )
    .returning({ id: customShellBroadcastTemplates.id })
  return deleted.length
}
