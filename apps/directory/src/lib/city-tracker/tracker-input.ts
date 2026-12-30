import { z } from "zod"

import { readTrackerDate, type TrackerDate } from "@/lib/city-tracker/tracker-date"
import {
  TRACKER_ADDRESS_MAX,
  TRACKER_GALLERY_MAX,
  TRACKER_LINK_MAX,
  TRACKER_NAME_MAX,
  TRACKER_NEWS_MAX,
  TRACKER_NEWS_SOURCE_MAX,
  TRACKER_NEWS_TITLE_MAX,
  TRACKER_SUMMARY_MAX,
} from "@/lib/city-tracker/tracker-fields"
import type { CustomValues } from "@/lib/directory/custom-fields"
import type { WrittenPageNode } from "@/lib/pages/written-page-body"
import { POST_CREDIT_MAX } from "@/lib/posts/post-blocks"

/**
 * A place's fields as a door takes them. It checks shapes and lengths; the
 * server's own cleaning decides what is kept.
 */

/** A date that is one: a real day, on the first day of the month, season or year it names. */
export const trackerDateInput = z.unknown().transform((value, context): TrackerDate => {
  const date = readTrackerDate(value)
  if (date) return date
  context.addIssue({ code: "custom", message: "That is not a date." })
  return z.NEVER
})

export const trackerDetailsShape = {
  name: z.string().max(TRACKER_NAME_MAX),
  address: z.string().max(TRACKER_ADDRESS_MAX),
  summary: z.string().max(TRACKER_SUMMARY_MAX),
  body: z.custom<WrittenPageNode>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
  photo: z.string().max(600),
  photoFocus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).nullable(),
  photoCredit: z.string().max(POST_CREDIT_MAX),
  photoCreditUrl: z.string().max(600),
  gallery: z
    .array(z.object({ url: z.string().max(2000), credit: z.string().max(POST_CREDIT_MAX), creditUrl: z.string().max(600) }))
    .max(TRACKER_GALLERY_MAX),
  website: z.string().max(TRACKER_LINK_MAX),
  news: z
    .array(
      z.object({
        url: z.string().max(TRACKER_LINK_MAX),
        title: z.string().max(TRACKER_NEWS_TITLE_MAX),
        source: z.string().max(TRACKER_NEWS_SOURCE_MAX),
        date: z.string().max(10),
      })
    )
    .max(TRACKER_NEWS_MAX),
  customValues: z.custom<CustomValues>((value) => typeof value === "object" && value !== null && !Array.isArray(value)),
}
