import { z } from "zod"

/**
 * The walk editing settings, one for the whole install, saved in the ⋮ of Projects,
 * under Walk editing (`workspace/docs/smooth-cuts.md`, `workspace/docs/review-list.md`).
 *
 * - **Smooth every cut:** Tyler, 8 Dec 2026, "On their own": every cut on the
 *   footage gets a short sound fade and a short crossfade, with this switch
 *   to turn them off.
 * - **The finders:** what each finder in the editor's Review list looks for.
 *   Each can be switched off. Still has its own number of seconds, from the
 *   walking-tour-edit skill (6), and Music its own shortest stretch (5);
 *   the rest find more or less on Low, Medium and High. Windy joined on
 *   23 Dec 2026 (Features/15 Part 1); settings saved before it read it as on,
 *   at Medium.
 */

export const FINDER_IDS = ["still", "fumble", "loud", "dark", "bright", "shaky", "blurry", "music", "windy"] as const
export type FinderId = (typeof FINDER_IDS)[number]

export const FINDER_LEVELS = ["low", "medium", "high"] as const
export type FinderLevel = (typeof FINDER_LEVELS)[number]

export const FINDER_LEVEL_LABELS: Record<FinderLevel, string> = {
  low: "Only the worst",
  medium: "Medium",
  high: "Finds more",
}

/** What each finder is called on screen, and what it looks for. */
export const FINDERS: Record<FinderId, { label: string; row: string; hint: string }> = {
  still: { label: "Still", row: "Still", hint: "The video barely changes, such as waiting at a light." },
  fumble: { label: "Fumbles", row: "Fumble", hint: "One close, blurry, even thing fills most of the frame, such as a hand or an umbrella." },
  loud: { label: "Loud bursts", row: "Loud", hint: "Much louder than the minute around it, such as a siren, a horn or a gust of wind." },
  dark: { label: "Dark", row: "Dark", hint: "Much darker than the rest of the walk, such as a tunnel or a shop door." },
  bright: { label: "Bright", row: "Bright", hint: "Much brighter than the rest of the walk, such as the sun in the lens." },
  shaky: { label: "Shaky", row: "Shaky", hint: "The video jumps about much more than walking does." },
  blurry: { label: "Blurry or wet lens", row: "Blurry", hint: "Much softer than the rest of the walk, such as rain on the lens or lost focus." },
  music: {
    label: "Music",
    row: "Music",
    hint: "Music playing in the footage's own sound, such as a shop or a busker, which can get a video claimed on YouTube. Music on the Music track is never listed.",
  },
  windy: { label: "Windy", row: "Windy", hint: "Wind rumbling in the microphone, much more than the rest of the walk has." },
}

export const MIN_STILL_SECONDS = 3
export const MAX_STILL_SECONDS = 60
/** How short a stretch of music is still listed (Features/08 Part 5). */
export const MIN_MUSIC_SECONDS = 2
export const MAX_MUSIC_SECONDS = 60

const finderSchema = z.object({ on: z.boolean(), level: z.enum(FINDER_LEVELS) }).strict()

export const walkEditSettingsSchema = z
  .object({
    smoothCuts: z.boolean(),
    stillSeconds: z.number().int().min(MIN_STILL_SECONDS).max(MAX_STILL_SECONDS),
    musicSeconds: z.number().int().min(MIN_MUSIC_SECONDS).max(MAX_MUSIC_SECONDS),
    finders: z.object(Object.fromEntries(FINDER_IDS.map((id) => [id, finderSchema])) as Record<FinderId, typeof finderSchema>).strict(),
  })
  .strict()

export type WalkEditSettings = z.infer<typeof walkEditSettingsSchema>

export const DEFAULT_WALK_EDIT_SETTINGS: WalkEditSettings = {
  smoothCuts: true,
  stillSeconds: 6,
  musicSeconds: 5,
  finders: Object.fromEntries(FINDER_IDS.map((id) => [id, { on: true, level: "medium" }])) as WalkEditSettings["finders"],
}

/**
 * The saved settings, each part read on its own, so a value saved before a
 * finder existed still keeps everything else it says. Anything unreadable is
 * the starting value.
 */
export function readWalkEditSettings(value: unknown): WalkEditSettings {
  const saved = (value && typeof value === "object" ? value : {}) as Record<string, unknown>
  const savedFinders = (saved.finders && typeof saved.finders === "object" ? saved.finders : {}) as Record<string, unknown>
  const smoothCuts = z.boolean().safeParse(saved.smoothCuts)
  const stillSeconds = walkEditSettingsSchema.shape.stillSeconds.safeParse(saved.stillSeconds)
  const musicSeconds = walkEditSettingsSchema.shape.musicSeconds.safeParse(saved.musicSeconds)
  return {
    smoothCuts: smoothCuts.success ? smoothCuts.data : DEFAULT_WALK_EDIT_SETTINGS.smoothCuts,
    stillSeconds: stillSeconds.success ? stillSeconds.data : DEFAULT_WALK_EDIT_SETTINGS.stillSeconds,
    musicSeconds: musicSeconds.success ? musicSeconds.data : DEFAULT_WALK_EDIT_SETTINGS.musicSeconds,
    finders: Object.fromEntries(
      FINDER_IDS.map((id) => {
        const finder = finderSchema.safeParse(savedFinders[id])
        return [id, finder.success ? finder.data : DEFAULT_WALK_EDIT_SETTINGS.finders[id]]
      })
    ) as WalkEditSettings["finders"],
  }
}
