import { eq } from "drizzle-orm"

import { readWordsToAvoid, type WordsToAvoid } from "@/lib/video/words-to-avoid"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoSettings } from "@/server/video/schema"

/** The words to avoid (`workspace/docs/words-to-avoid.md`), one list for the whole install. */
export async function getWordsToAvoid(database: CustomShellDb = db): Promise<WordsToAvoid> {
  const [row] = await database
    .select({ list: videoSettings.wordsToAvoid })
    .from(videoSettings)
    .where(eq(videoSettings.id, "default"))
    .limit(1)
  return readWordsToAvoid(row?.list)
}

export async function saveWordsToAvoid(list: WordsToAvoid, database: CustomShellDb = db) {
  const at = now()
  await database
    .insert(videoSettings)
    .values({ id: "default", wordsToAvoid: list, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({ target: videoSettings.id, set: { wordsToAvoid: list, updatedAt: at } })
}
