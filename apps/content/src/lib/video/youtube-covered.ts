/**
 * Where YouTube draws over a thumbnail, as shares of the picture (YouTube's
 * covered spots, thumbnails.md). The board shades these spots so words
 * are not put under them. Each spot carries what covers it, shown as its
 * label.
 *
 * A wide thumbnail: the video's length in the bottom-right corner, on every
 * list, and the red line along the bottom once someone has watched part of it.
 * A tall cover: the title and view count over its bottom on a phone's Shorts
 * shelf, and the ⋮ in its top-right corner.
 *
 * Measured on youtube.com on 9 Dec 2026, signed out, with each spot's box
 * read against its thumbnail's box (thumbnails.md has the numbers):
 * - the length badge on a 500 px wide search result and on the 248 px wide
 *   videos beside a playing one, with both a short ("0:07") and a long
 *   ("3:59:02") length; the spot covers the largest of them;
 * - the Shorts shelf on a phone (390 px wide, cards 175 px wide), whose title
 *   starts 74% down the cover, and its ⋮ button.
 * The watched line was not measured: it only shows for an account that has
 * watched the video. Its height is a guess at YouTube's thin bar.
 */

import type { ThumbnailShape } from "@/lib/video/thumbnails"

export type CoveredSpot = {
  label: string
  x: number
  y: number
  width: number
  height: number
  /**
   * Drawn as what YouTube puts there rather than a grey box: the video's
   * length in its dark badge, or the red bar of a part-watched video.
   */
  example?: "length-badge" | "watched-bar"
}

export const YOUTUBE_COVERED_SPOTS: Record<ThumbnailShape, CoveredSpot[]> = {
  wide: [
    { label: "Video length", x: 0.78, y: 0.79, width: 0.21, height: 0.19, example: "length-badge" },
    { label: "Watched line", x: 0, y: 0.97, width: 1, height: 0.03, example: "watched-bar" },
  ],
  tall: [
    { label: "Title and views", x: 0, y: 0.74, width: 1, height: 0.26 },
    { label: "Menu", x: 0.77, y: 0, width: 0.23, height: 0.15 },
  ],
}

/** The browser's memory of the switch: on until switched off. */
export const COVERED_SPOTS_KEY = "content-thumbnail-covered-spots"
export const COVERED_SPOTS_CHOICES = ["on", "off"] as const
