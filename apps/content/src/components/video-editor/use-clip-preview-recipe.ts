import * as React from "react"

import { loadClipPreviewRecipe } from "@/lib/api/video/clip-preview"
import { DEFAULT_CLIP_PREVIEW_RECIPE, type ClipPreviewRecipe } from "@/lib/video/clip-preview-recipe"

/**
 * The Clip preview recipe (its card in the ⋮ of Projects, under Clip preview), read from the server
 * once per page and held, so the editor's tool and the setting in the ⋮ agree
 * and a change on either shows on the other at once. The starting recipe
 * stands in until the read lands, or when it fails.
 */

let held: ClipPreviewRecipe | null = null
let reading: Promise<ClipPreviewRecipe> | null = null
const listeners = new Set<() => void>()

export function heldClipPreviewRecipe() {
  return held
}

export function holdClipPreviewRecipe(recipe: ClipPreviewRecipe) {
  held = recipe
  listeners.forEach((listener) => listener())
}

/** Reads the recipe once per page; later calls share the first read. */
export function readClipPreviewRecipe(): Promise<ClipPreviewRecipe> {
  if (held) return Promise.resolve(held)
  reading ??= loadClipPreviewRecipe()
    .then((recipe) => {
      if (!held) holdClipPreviewRecipe(recipe)
      return held ?? recipe
    })
    .catch((error: unknown) => {
      reading = null
      throw error
    })
  return reading
}

export function useClipPreviewRecipe(): ClipPreviewRecipe {
  const [recipe, setRecipe] = React.useState<ClipPreviewRecipe>(held ?? DEFAULT_CLIP_PREVIEW_RECIPE)
  React.useEffect(() => {
    const listener = () => setRecipe(held ?? DEFAULT_CLIP_PREVIEW_RECIPE)
    listeners.add(listener)
    if (held) listener()
    else readClipPreviewRecipe().catch(() => undefined)
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return recipe
}
