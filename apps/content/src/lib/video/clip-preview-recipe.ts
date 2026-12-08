import { z } from "zod"

/**
 * The Clip preview recipe (`workspace/docs/clip-preview.md`): how every
 * preview made with the Clip preview tool is laid. One recipe for every video
 * (Tyler, 8 Dec 2026: "One for every video"), kept on Settings → App
 * settings → Clip preview.
 *
 * The starting values are the walking-tour edit's: 3 second clips, a 0.3
 * second crossfade, "In this video..." over the preview, a 1.5 second fade
 * into the video proper, and each clip's own sound (Tyler: "Each clip's own
 * sound").
 *
 * Kept apart from `clip-preview.ts` because the timeline's schema reads the
 * roles below, and that file reads the schema.
 */

/** What a clip is to the preview: one of its clips, the words over it, or the music under it. */
export const PREVIEW_ROLES = ["clip", "text", "music"] as const
export type PreviewRole = (typeof PREVIEW_ROLES)[number]

/** What the preview sounds like. */
export const PREVIEW_SOUNDS = ["own", "none", "music"] as const
export type PreviewSound = (typeof PREVIEW_SOUNDS)[number]

export const PREVIEW_SOUND_LABELS: Record<PreviewSound, string> = {
  own: "Each clip's own sound",
  none: "No sound",
  music: "Music under it",
}

export const MIN_PREVIEW_SECONDS = 1
export const MAX_PREVIEW_SECONDS = 10
export const PREVIEW_WORDS_MAX = 120

/** Whole or half seconds, so 2.5 is fine and 2.3 is not. */
const halfSeconds = (value: number) => Number.isInteger(value * 2)

export const clipPreviewRecipeSchema = z
  .object({
    seconds: z.number().min(MIN_PREVIEW_SECONDS).max(MAX_PREVIEW_SECONDS).refine(halfSeconds),
    // 0 is no crossfade; otherwise the editor's own crossfade bounds.
    crossfadeMs: z
      .number()
      .int()
      .min(0)
      .max(2000)
      .refine((ms) => ms === 0 || ms >= 100),
    text: z.boolean(),
    words: z.string().trim().min(1).max(PREVIEW_WORDS_MAX),
    // 0 is no fade; otherwise the editor's own fade bounds.
    fadeInMs: z
      .number()
      .int()
      .min(0)
      .max(5000)
      .refine((ms) => ms === 0 || ms >= 200),
    sound: z.enum(PREVIEW_SOUNDS),
    zoom: z.boolean(),
  })
  .strict()

export type ClipPreviewRecipe = z.infer<typeof clipPreviewRecipeSchema>

export const DEFAULT_CLIP_PREVIEW_RECIPE: ClipPreviewRecipe = {
  seconds: 3,
  crossfadeMs: 300,
  text: true,
  words: "In this video...",
  fadeInMs: 1500,
  sound: "own",
  zoom: false,
}

export const RECIPE_INVALID_MESSAGE =
  "Seconds a clip is 1 to 10 in whole or half seconds, the crossfade 0 or 0.1 to 2 seconds, the fade-in 0 or 0.2 to 5 seconds, and the words 1 to 120 characters."

export const PREVIEW_SECONDS_MESSAGE = "Seconds a clip is 1 to 10, in whole or half seconds."

/** The saved recipe, each part the starting value when it is missing or out of range. */
export function readClipPreviewRecipe(value: unknown): ClipPreviewRecipe {
  const saved = value && typeof value === "object" ? (value as Record<string, unknown>) : {}
  const recipe = { ...DEFAULT_CLIP_PREVIEW_RECIPE }
  for (const key of Object.keys(DEFAULT_CLIP_PREVIEW_RECIPE) as (keyof ClipPreviewRecipe)[]) {
    const read = clipPreviewRecipeSchema.shape[key].safeParse(saved[key])
    if (read.success) (recipe as Record<string, unknown>)[key] = read.data
  }
  return recipe
}

/** Seconds typed in a box, or null when they aren't 1 to 10 in whole or half seconds. */
export function previewSecondsFrom(text: string): number | null {
  const trimmed = text.trim()
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null
  const read = clipPreviewRecipeSchema.shape.seconds.safeParse(Number(trimmed))
  return read.success ? read.data : null
}
