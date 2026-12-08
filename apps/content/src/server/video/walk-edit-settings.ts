import { eq } from "drizzle-orm"

import { readWalkEditSettings, type WalkEditSettings } from "@/lib/video/walk-edit-settings"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoSettings } from "@/server/video/schema"

/** The walk editing settings (walk-edit-settings.ts), one for the whole install like the Clip preview recipe. */
export async function getWalkEditSettings(database: CustomShellDb = db): Promise<WalkEditSettings> {
  const [row] = await database
    .select({ walkEdit: videoSettings.walkEdit })
    .from(videoSettings)
    .where(eq(videoSettings.id, "default"))
    .limit(1)
  return readWalkEditSettings(row?.walkEdit)
}

export async function saveWalkEditSettings(settings: WalkEditSettings, database: CustomShellDb = db) {
  const at = now()
  await database
    .insert(videoSettings)
    .values({ id: "default", walkEdit: settings, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: videoSettings.id,
      set: { walkEdit: settings, updatedAt: at },
    })
}
