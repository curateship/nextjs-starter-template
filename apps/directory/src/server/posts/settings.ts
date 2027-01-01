import { eq } from "drizzle-orm"

import { cleanPostSettings, type PostExtras, type PostSettings } from "@/lib/posts/post-settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { postSettings } from "@/server/posts/schema"

/** How posts look, in the left ⋮ of Posts. A site with no row has the starting answers. */
export async function readPostSettings(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<PostSettings> {
  const [row] = await database
    .select({ settings: postSettings.settings })
    .from(postSettings)
    .where(eq(postSettings.workspaceId, workspaceId))
    .limit(1)
  return cleanPostSettings(row?.settings)
}

/** Saves only what was sent, so two switches flipped quickly never undo each other. */
export async function savePostSettings(
  workspaceId: string,
  patch: Partial<Omit<PostSettings, "extras">> & { extras?: Partial<PostExtras> },
  database: CustomShellDb = db
): Promise<PostSettings> {
  const saved = await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(postSettings).values({ workspaceId, settings: {}, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx
      .select({ settings: postSettings.settings })
      .from(postSettings)
      .where(eq(postSettings.workspaceId, workspaceId))
      .for("update")
    const current = cleanPostSettings(row?.settings)
    const next = cleanPostSettings({ ...current, ...patch, extras: { ...current.extras, ...patch.extras } })
    await tx.update(postSettings).set({ settings: next, updatedAt: at }).where(eq(postSettings.workspaceId, workspaceId))
    return next
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}
