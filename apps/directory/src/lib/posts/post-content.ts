import type { CustomValues } from "@/lib/directory/custom-fields"
import type { PostDocument } from "@/lib/posts/post-blocks"

/**
 * Everything on a post that readers see, which is everything that waits for
 * Update on a published one (task posts/01, Part 4; Tyler, 29 Dec 2026, on
 * what waits: "Everything readers see").
 *
 * What says where a post shows, rather than what it says, is not here and
 * works at once: featured, pins, off the home page, its series and its
 * published date.
 */
export type PostContent = {
  title: string
  slug: string
  body: PostDocument
  summary: string
  coverImage: string
  coverCredit: string
  coverCreditUrl: string
  /** The spot every crop keeps in view, in percent from the left and the top. */
  coverFocusX: number
  coverFocusY: number
  coverShape: PostCoverShape
  coverVideo: string
  /** Sorted, so two lists of the same categories are the same list. */
  categoryIds: string[]
  kindId: string | null
  customValues: CustomValues
  cardTitle: string
  seoTitle: string
  seoDescription: string
}

export const POST_CONTENT_KEYS = [
  "title",
  "slug",
  "body",
  "summary",
  "coverImage",
  "coverCredit",
  "coverCreditUrl",
  "coverFocusX",
  "coverFocusY",
  "coverShape",
  "coverVideo",
  "categoryIds",
  "kindId",
  "customValues",
  "cardTitle",
  "seoTitle",
  "seoDescription",
] as const satisfies readonly (keyof PostContent)[]

export const POST_COVER_SHAPES = ["wide", "tall", "full"] as const
export type PostCoverShape = (typeof POST_COVER_SHAPES)[number]
export const POST_COVER_SHAPE_LABELS: Record<PostCoverShape, string> = {
  wide: "Wide strip",
  tall: "Taller",
  full: "Full width of the page",
}

export function readCoverShape(value: unknown): PostCoverShape {
  return POST_COVER_SHAPES.find((shape) => shape === value) ?? "wide"
}
