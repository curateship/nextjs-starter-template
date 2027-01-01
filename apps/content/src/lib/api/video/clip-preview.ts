import { createServerFn } from "@tanstack/react-start"

import { clipPreviewRecipeSchema, type ClipPreviewRecipe } from "@/lib/video/clip-preview-recipe"
import { adminGet, adminPost } from "@/server/guards"
import { getClipPreviewRecipe, saveClipPreviewRecipe } from "@/server/video/clip-preview-recipe"

/**
 * The Clip preview recipe (`workspace/docs/clip-preview.md`): read by the
 * editor's Clip preview tool and saved in the ⋮ of Projects, under Clip preview. The
 * preview itself lives on the timeline and goes out with the editor's saves.
 */

const loadRecipeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async () => getClipPreviewRecipe())

export function loadClipPreviewRecipe(): Promise<ClipPreviewRecipe> {
  return loadRecipeFn()
}

const saveRecipeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(clipPreviewRecipeSchema)
  .handler(async ({ data }) => saveClipPreviewRecipe(data))

export function saveClipPreviewRecipeSetting(recipe: ClipPreviewRecipe) {
  return saveRecipeFn({ data: recipe })
}
