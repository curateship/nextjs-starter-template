import { RESERVED_TRACKER_SLUGS } from "@/lib/city-tracker/tracker-fields"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { PostViewSpan } from "@/lib/posts/post-views"
import type { CustomShellDb } from "@/server/db"
import { pageViewsBetween, pageViewTotals, readPageViews } from "@/server/directory/page-views"

/** How often each place's page on City tracker was opened (task city-tracker/01, Part 17). */

const PATH = "/city-tracker/"

export const placeViewTotals = (workspaceId: string, days: ListingViewRange, database?: CustomShellDb, at?: Date) =>
  pageViewTotals(PATH, workspaceId, days, database, at)

export const readPlaceViews = (workspaceId: string, slug: string, days: PostViewSpan, database?: CustomShellDb, at?: Date) =>
  readPageViews(PATH, workspaceId, slug, days, database, at)

/** Every place's views together. Busiest neighbourhoods has an address like a place's, and is not one. */
export const placesViewsBetween = (workspaceId: string, from: number, until: number, database?: CustomShellDb, at?: Date) =>
  pageViewsBetween(PATH, workspaceId, from, until, RESERVED_TRACKER_SLUGS, database, at)
