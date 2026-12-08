import { eq } from "drizzle-orm"

import { readClipPreviewRecipe, type ClipPreviewRecipe } from "@/lib/video/clip-preview-recipe"
import { now } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { videoSettings } from "@/server/video/schema"

/** The Clip preview recipe (clip-preview-recipe.ts), one for the whole install like the subtitle check. */
export async function getClipPreviewRecipe(database: CustomShellDb = db): Promise<ClipPreviewRecipe> {
  const [row] = await database
    .select({ recipe: videoSettings.clipPreview })
    .from(videoSettings)
    .where(eq(videoSettings.id, "default"))
    .limit(1)
  return readClipPreviewRecipe(row?.recipe)
}

export async function saveClipPreviewRecipe(recipe: ClipPreviewRecipe, database: CustomShellDb = db) {
  const at = now()
  await database
    .insert(videoSettings)
    .values({ id: "default", clipPreview: recipe, createdAt: at, updatedAt: at })
    .onConflictDoUpdate({
      target: videoSettings.id,
      set: { clipPreview: recipe, updatedAt: at },
    })
}
