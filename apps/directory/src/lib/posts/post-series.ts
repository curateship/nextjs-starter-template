import type { PostStage } from "@/lib/posts/post-stages"

/** Several posts told in order (task posts/01, Part 6), as the Posts dashboard works on them. */

export const SERIES_SORT_COLUMNS = ["title", "posts", "updated"] as const
export type SeriesSortColumn = (typeof SERIES_SORT_COLUMNS)[number]

/** A name reads best from A, and a count or a date from the biggest. */
export function seriesSortDirection(column: SeriesSortColumn): "asc" | "desc" {
  return column === "title" ? "asc" : "desc"
}

export type PostSeriesRow = {
  id: string
  title: string
  slug: string
  intro: string
  coverImage: string
  /** Every post in it. */
  posts: number
  /** The ones readers see. Its page is up while there is at least one. */
  published: number
  updatedAt: Date
}

/** A post on the open series' Posts card, or one "Add a post" offers. */
export type SeriesPost = {
  id: string
  title: string
  coverImage: string
  stage: PostStage
}
export type SeriesPostChoice = SeriesPost & {
  /** The series it is in now, or null. */
  series: { id: string; title: string } | null
}

export type SeriesForEdit = {
  series: Omit<PostSeriesRow, "posts" | "published">
  posts: SeriesPost[]
}

/** What came of adding posts: done, or something that has to be agreed to first. */
export type SeriesJoin =
  | { kind: "added"; ids: string[] }
  | { kind: "asks"; series: string; moving: { title: string; from: string }[] }

/** How many posts "Add a post" lists at once. */
export const SERIES_POST_CHOICES = 20
