import { eq } from "drizzle-orm"

import { cleanPeopleSettings, type PeopleSettings } from "@/lib/directory-people/people-settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { directoryPeopleSettings } from "@/server/directory-people/schema"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"

/** People's settings, in its left ⋮. A site with no row has the starting answers. */
export async function readPeopleSettings(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<PeopleSettings> {
  const [row] = await database
    .select({ settings: directoryPeopleSettings.settings })
    .from(directoryPeopleSettings)
    .where(eq(directoryPeopleSettings.workspaceId, workspaceId))
    .limit(1)
  return cleanPeopleSettings(row?.settings)
}

/** Saves only what was sent, so two switches flipped quickly never undo each other. */
export async function savePeopleSettings(
  workspaceId: string,
  patch: Partial<PeopleSettings>,
  database: CustomShellDb = db
): Promise<PeopleSettings> {
  const saved = await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(directoryPeopleSettings).values({ workspaceId, settings: {}, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx
      .select({ settings: directoryPeopleSettings.settings })
      .from(directoryPeopleSettings)
      .where(eq(directoryPeopleSettings.workspaceId, workspaceId))
      .for("update")
    const next = cleanPeopleSettings({ ...cleanPeopleSettings(row?.settings), ...patch })
    await tx
      .update(directoryPeopleSettings)
      .set({ settings: next, updatedAt: at })
      .where(eq(directoryPeopleSettings.workspaceId, workspaceId))
    return next
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}
