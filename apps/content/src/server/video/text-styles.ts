import { and, desc, eq, isNull } from "drizzle-orm"

import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoTextStyles } from "@/server/video/schema"
import { findWorkspaceIdForRequest } from "@/server/workspaces/for-request"
import {
  TEXT_STYLE_NOT_FOUND_MESSAGE,
  textStyleSchema,
  type TextStyle,
} from "@/lib/video/thumbnails"

/**
 * Saved word styles (thumbnails.md, "Saved word styles"): a words layer's look
 * under a name, for everyone on the site (Tyler, 9 Dec 2026). Only its maker
 * or a site admin deletes one, as templates work.
 */

export type TextStyleRow = { id: string; name: string; style: TextStyle; mine: boolean; can_change: boolean }

function serialize(row: typeof videoTextStyles.$inferSelect, owner: string, admin = false): TextStyleRow | null {
  // A style saved before a field changed its range is left out rather than breaking the list.
  const style = textStyleSchema.safeParse(row.style)
  const mine = row.userId === owner
  return style.success ? { id: row.id, name: row.name, style: style.data, mine, can_change: mine || admin } : null
}

/** The site's styles, newest first; with no site, the person's own. */
export async function listTextStyles(owner: string, database: CustomShellDb = db, admin = false) {
  const workspaceId = await findWorkspaceIdForRequest(owner, database)
  const rows = await database
    .select()
    .from(videoTextStyles)
    .where(
      workspaceId
        ? eq(videoTextStyles.workspaceId, workspaceId)
        : and(isNull(videoTextStyles.workspaceId), eq(videoTextStyles.userId, owner))
    )
    .orderBy(desc(videoTextStyles.createdAt))
  return rows.flatMap((row) => serialize(row, owner, admin) ?? [])
}

export async function saveTextStyle(owner: string, name: string, style: TextStyle, database: CustomShellDb = db) {
  const [created] = await database
    .insert(videoTextStyles)
    .values({
      id: uuid(),
      workspaceId: await findWorkspaceIdForRequest(owner, database),
      userId: owner,
      name: name.trim(),
      style: textStyleSchema.parse(style),
      createdAt: now(),
    })
    .returning()
  const row = serialize(created, owner)
  if (!row) throw new Error(TEXT_STYLE_NOT_FOUND_MESSAGE)
  return row
}

/** Its maker, or a site admin, takes a style away. One from another site is never found. */
export async function deleteTextStyle(owner: string, styleId: string, isAdmin: boolean, database: CustomShellDb = db) {
  const style = (await listTextStyles(owner, database)).find((one) => one.id === styleId)
  if (!style || (!style.mine && !isAdmin)) throw new Error(TEXT_STYLE_NOT_FOUND_MESSAGE)
  await database.delete(videoTextStyles).where(eq(videoTextStyles.id, styleId))
}
