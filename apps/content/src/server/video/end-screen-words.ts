import { eq } from "drizzle-orm"

import { readEndScreenWords, type EndScreenBackdrop } from "@/lib/video/end-screen-backdrop"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoSettings } from "@/server/video/schema"

/** The end screen backdrop's words the next video starts with (end-screen-backdrop.ts), one pair for the whole install like the Clip preview recipe. */
export async function getEndScreenWords(database: CustomShellDb = db): Promise<EndScreenBackdrop> {
  const [row] = await database
    .select({ words: videoSettings.endScreenWords })
    .from(videoSettings)
    .where(eq(videoSettings.id, "default"))
    .limit(1)
  return readEndScreenWords(row?.words)
}

export async function saveEndScreenWords(words: EndScreenBackdrop, database: CustomShellDb = db) {
  const at = now()
  await database
    .insert(videoSettings)
    .values({ id: "default", endScreenWords: words, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: videoSettings.id,
      set: { endScreenWords: words, updatedAt: at },
    })
}
