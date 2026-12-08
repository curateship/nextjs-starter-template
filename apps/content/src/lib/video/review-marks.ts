import { z } from "zod"

/**
 * What the Review list keeps on the timeline (`workspace/docs/review-list.md`):
 *
 * - **Marks:** stretches marked while playing, I where one starts and O where
 *   it ends (Tyler, 8 Dec 2026: "I starts, O ends"). A mark is a shaded band
 *   on the timeline, never a pin, and it follows every edit as a subtitle
 *   does. Cut or Keep in the Review list takes it away.
 * - **Kept:** the finders' finds Tyler pressed Keep on, by the file and the
 *   moment of it, so a find kept once is never listed again, however the
 *   footage is cut since.
 */

const MAX_REVIEW_MARKS = 500
const MAX_REVIEW_KEPT = 2_000
/** The shortest mark: an I and an O pressed together mark nothing. */
const MIN_MARK_MS = 300

const reviewMarkSchema = z
  .object({
    id: z.string().min(1).max(64),
    startMs: z.number().finite().min(0),
    endMs: z.number().finite().min(0),
  })
  .strict()

export type ReviewMark = z.infer<typeof reviewMarkSchema>

export const timelineReviewSchema = z
  .object({
    marks: z.array(reviewMarkSchema).max(MAX_REVIEW_MARKS).optional(),
    kept: z.array(z.string().min(1).max(200)).max(MAX_REVIEW_KEPT).optional(),
  })
  .strict()

type TimelineReview = z.infer<typeof timelineReviewSchema>

/** The timeline's review part as saved: absent when there is nothing to keep. */
export function savedReview(marks: ReviewMark[], kept: string[]): TimelineReview | undefined {
  if (!marks.length && !kept.length) return undefined
  return { ...(marks.length ? { marks } : {}), ...(kept.length ? { kept } : {}) }
}

/** A new mark from an I at `fromMs` and an O at `toMs`, either way round; null when too short. */
export function markBetween(id: string, fromMs: number, toMs: number): ReviewMark | null {
  const startMs = Math.max(0, Math.min(fromMs, toMs))
  const endMs = Math.max(fromMs, toMs)
  return endMs - startMs < MIN_MARK_MS ? null : { id, startMs: Math.round(startMs), endMs: Math.round(endMs) }
}
