import { z } from "zod"

import { FINDER_IDS, FINDER_LEVELS, type FinderId, type FinderLevel, type WalkEditSettings } from "./walk-edit-settings"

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
 * - **Choices:** the last ten Cuts and Keeps of each kind of find, so the
 *   list can offer a stricter level when most are kept (Features/15 Part 6).
 */

const MAX_REVIEW_MARKS = 500
const MAX_REVIEW_KEPT = 2_000
/** The shortest mark: an I and an O pressed together mark nothing. */
const MIN_MARK_MS = 300

/** How many of a kind's last choices are looked at, and how many must be Keeps. Tyler, 23 Dec 2026: "Kept 8 of 10". */
export const CHOICES_COUNTED = 10
const KEEPS_TO_OFFER = 8

/** One kind's last choices, oldest first: "k" for a Keep, "c" for a Cut. */
export type ReviewChoices = Partial<Record<FinderId, string>>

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
    choices: z.partialRecord(z.enum(FINDER_IDS), z.string().regex(new RegExp(`^[kc]{1,${CHOICES_COUNTED}}$`))).optional(),
  })
  .strict()

type TimelineReview = z.infer<typeof timelineReviewSchema>

/** The timeline's review part as saved: absent when there is nothing to keep. */
export function savedReview(marks: ReviewMark[], kept: string[], choices: ReviewChoices): TimelineReview | undefined {
  const chosen = Object.keys(choices).length > 0
  if (!marks.length && !kept.length && !chosen) return undefined
  return { ...(marks.length ? { marks } : {}), ...(kept.length ? { kept } : {}), ...(chosen ? { choices } : {}) }
}

/** The choices with one more Cut or Keep of a kind, the oldest dropped past ten. */
export function withChoice(choices: ReviewChoices, kind: FinderId | undefined, choice: "k" | "c"): ReviewChoices {
  return kind ? { ...choices, [kind]: `${choices[kind] ?? ""}${choice}`.slice(-CHOICES_COUNTED) } : choices
}

/** The choices with one kind's forgotten, so its offer waits for ten more. */
export function withoutChoices(choices: ReviewChoices, kind: FinderId): ReviewChoices {
  const { [kind]: _gone, ...rest } = choices
  return rest
}

/** One level nearer "Only the worst", or null when the finder is there already. */
export function stricterLevel(level: FinderLevel): FinderLevel | null {
  return FINDER_LEVELS[FINDER_LEVELS.indexOf(level) - 1] ?? null
}

/** The kind to offer a stricter level for: at least 8 of its last ten finds were kept, and there is a stricter level. */
export function levelOffer(choices: ReviewChoices, settings: WalkEditSettings): { kind: FinderId; keeps: number; level: FinderLevel } | null {
  for (const kind of FINDER_IDS) {
    const last = choices[kind] ?? ""
    const keeps = [...last].filter((choice) => choice === "k").length
    const level = stricterLevel(settings.finders[kind].level)
    if (last.length === CHOICES_COUNTED && keeps >= KEEPS_TO_OFFER && level && settings.finders[kind].on) return { kind, keeps, level }
  }
  return null
}

/** A new mark from an I at `fromMs` and an O at `toMs`, either way round; null when too short. */
export function markBetween(id: string, fromMs: number, toMs: number): ReviewMark | null {
  const startMs = Math.max(0, Math.min(fromMs, toMs))
  const endMs = Math.max(fromMs, toMs)
  return endMs - startMs < MIN_MARK_MS ? null : { id, startMs: Math.round(startMs), endMs: Math.round(endMs) }
}
