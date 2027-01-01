import { eq } from "drizzle-orm"

import { cleanTrackerSettings, withTrackerAnswers, type TrackerSettings, type TrackerSettingsPatch } from "@/lib/city-tracker/tracker-settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { cityTrackerSettings } from "@/server/city-tracker/schema"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"

/** City tracker's settings, in its left ⋮. A site with no row has the starting answers. */
export async function readTrackerSettings(
  workspaceId: string,
  database: Pick<CustomShellDb, "select"> = db
): Promise<TrackerSettings> {
  const [row] = await database
    .select({ settings: cityTrackerSettings.settings })
    .from(cityTrackerSettings)
    .where(eq(cityTrackerSettings.workspaceId, workspaceId))
    .limit(1)
  return cleanTrackerSettings(row?.settings)
}

/** Saves only what was sent, so two answers changed quickly never undo each other. */
export async function saveTrackerSettings(
  workspaceId: string,
  patch: TrackerSettingsPatch,
  database: CustomShellDb = db
): Promise<TrackerSettings> {
  const saved = await database.transaction(async (tx) => {
    const at = now()
    await tx.insert(cityTrackerSettings).values({ workspaceId, settings: {}, updatedAt: at }).onConflictDoNothing()
    const [row] = await tx
      .select({ settings: cityTrackerSettings.settings })
      .from(cityTrackerSettings)
      .where(eq(cityTrackerSettings.workspaceId, workspaceId))
      .for("update")
    const next = cleanTrackerSettings(withTrackerAnswers(cleanTrackerSettings(row?.settings), patch))
    await tx
      .update(cityTrackerSettings)
      .set({ settings: next, updatedAt: at })
      .where(eq(cityTrackerSettings.workspaceId, workspaceId))
    return next
  })
  clearPublicDirectoryCache(workspaceId)
  return saved
}
