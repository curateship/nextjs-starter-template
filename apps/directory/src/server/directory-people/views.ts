import type { ListingViewRange } from "@/lib/directory/listing-sort"
import type { PostViewSpan } from "@/lib/posts/post-views"
import type { CustomShellDb } from "@/server/db"
import { pageViewTotals, readPageViews, weekOfViews } from "@/server/directory/page-views"

/** How often each person's page was opened (task people/01, Part 17). */

const PATH = "/people/"

export const personViewTotals = (workspaceId: string, days: ListingViewRange, database?: CustomShellDb, at?: Date) =>
  pageViewTotals(PATH, workspaceId, days, database, at)

export const readPersonViews = (workspaceId: string, slug: string, days: PostViewSpan, database?: CustomShellDb, at?: Date) =>
  readPageViews(PATH, workspaceId, slug, days, database, at)

export const weekOfPeopleViews = (workspaceId: string, database?: CustomShellDb, at?: Date) => weekOfViews(PATH, workspaceId, [], database, at)
