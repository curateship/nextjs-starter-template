import { z } from "zod"

import type { MediaCollectionSummary } from "@/lib/api/video/media"
import { MEDIA_TYPES, type MediaFilterValue, type MediaType } from "@/lib/video/media-saved-views"

/** The Media panel's "Show" rows that are not collections. */
export const THIS_VIDEO = "video"

export const MEDIA_TYPE_LABELS: Record<MediaType, string> = { video: "Videos", image: "Images", audio: "Sounds" }

/**
 * What the dropdown's button reads: "All media", "This video only", "Videos",
 * "Videos, Sounds · Rain walk". Types first, then the Show row unless it is
 * All files.
 */
export function describeMediaPick(value: MediaFilterValue, collections: MediaCollectionSummary[]) {
  const parts: string[] = []
  if (value.types.length) parts.push(value.types.map((type) => MEDIA_TYPE_LABELS[type]).join(", "))
  if (value.collection === THIS_VIDEO) parts.push("This video only")
  else if (value.collection === "uncollected") parts.push("Uncollected")
  else if (value.collection !== "all") {
    const name = collections.find((collection) => collection.id === value.collection)?.name
    if (name) parts.push(name)
  }
  return parts.length ? parts.join(" · ") : "All media"
}

/**
 * The Media panel's ticked types follow the person into every video (Tyler,
 * 5 Dec 2026: "type does not get remembered"), kept in this browser; the Show
 * row is kept per video beside the timeline's place (`editor-view-memory.ts`).
 */
export function mediaTypesStorageKey(personKey: string) {
  return `video-editor-media-types:${personKey}`
}

const typesSchema = z.array(z.enum(MEDIA_TYPES)).max(3)

/** The types kept, or none (every type) when nothing or something bad is kept. */
export function readMediaTypesChoice(key: string): MediaType[] {
  try {
    const parsed = typesSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? "[]"))
    return parsed.success ? parsed.data : []
  } catch {
    return []
  }
}

export function writeMediaTypesChoice(key: string, types: MediaType[]) {
  try {
    localStorage.setItem(key, JSON.stringify(types))
  } catch {
    // Storage may be blocked; the panel still works, it just forgets.
  }
}
