import { eq } from "drizzle-orm"

import { readSubtitleCheck, type SubtitleCheck } from "@/lib/video/subtitle-check"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoSettings } from "@/server/video/schema"

/** The subtitle check's numbers (subtitle-check.ts), one set for the whole install like the ad rules. */
export async function getSubtitleCheck(database: CustomShellDb = db): Promise<SubtitleCheck> {
  const [row] = await database
    .select({ check: videoSettings.subtitleCheck })
    .from(videoSettings)
    .where(eq(videoSettings.id, "default"))
    .limit(1)
  return readSubtitleCheck(row?.check)
}

export async function saveSubtitleCheck(check: SubtitleCheck, database: CustomShellDb = db) {
  const at = now()
  await database
    .insert(videoSettings)
    .values({ id: "default", subtitleCheck: check, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: videoSettings.id,
      set: { subtitleCheck: check, updatedAt: at },
    })
}
