import { z } from "zod"

/**
 * Pins once dropped on the timeline (`workspace/docs/timeline-markers.md`).
 * The editor has none any more (Tyler, 5 Dec 2026: "remove all the pin
 * stuff"). This is only what reading stored data needs: timelines saved
 * with pins still hold them, and every export's row keeps an "Intro" record
 * at 0:00 when it was drawn with an intro.
 */

export const MAX_TIMELINE_MARKERS = 100

export const timelineMarkerSchema = z
  .object({
    id: z.string().min(1).max(64),
    atMs: z.number().finite().min(0),
    name: z.string().max(100),
  })
  .strict()

export type TimelineMarker = z.infer<typeof timelineMarkerSchema>
