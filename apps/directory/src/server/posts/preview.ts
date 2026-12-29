import { and, eq, inArray } from "drizzle-orm"

import { postFirstSentence } from "@/lib/posts/first-sentence"
import { db, type CustomShellDb } from "@/server/db"
import { siteById } from "@/server/directory/public"
import { directoryListings } from "@/server/directory/schema"
import { withPostMap } from "@/server/posts/map"
import { findPostContent } from "@/server/posts/posts"
import { drawPostPage, type PublicPostPage } from "@/server/posts/public"
import { unreachableIn } from "@/server/posts/upkeep"

/**
 * A post as readers will see it, for an admin alone (task posts/01, Part 7).
 *
 * Drawn by the function the public page uses, from what is in the editor: a
 * draft's own words, or a published post's with the change that is waiting.
 * It never goes through the public page cache, so nothing here can be served
 * to a reader.
 */
export type PostPreview = PublicPostPage & {
  /** What readers won't see, one plain sentence each. */
  notes: string[]
}

export async function readPostPreview(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<PostPreview | null> {
  const [found, site] = await Promise.all([
    findPostContent(workspaceId, id, database),
    siteById(workspaceId, database),
  ])
  if (!found || !site) return null
  const { post, working } = found
  const [drawn, unreachable] = await Promise.all([
    drawPostPage(
      site,
      {
        ...working,
        id: post.id,
        firstSentence: postFirstSentence(working.body),
        seriesId: post.seriesId,
        publishedAt: post.publishedAt,
        revisedAt: post.revisedAt,
        checkedAt: post.checkedAt,
      },
      database
    ),
    unreachableIn(workspaceId, working.body, database),
  ])
  return {
    ...(await withPostMap(site.id, drawn, database)),
    notes: [
      ...(await hiddenCardNotes(workspaceId, unreachable.hiddenListingIds, database)),
      ...unreachable.brokenLinks.map((link) => `The link to ${link} no longer opens.`),
    ],
  }
}

/** "One card is hidden, because 43 Down is a draft." */
async function hiddenCardNotes(workspaceId: string, ids: string[], database: CustomShellDb): Promise<string[]> {
  if (!ids.length) return []
  const listings = await database
    .select({ id: directoryListings.id, title: directoryListings.title, status: directoryListings.status })
    .from(directoryListings)
    .where(and(eq(directoryListings.workspaceId, workspaceId), inArray(directoryListings.id, ids)))
  const byId = new Map(listings.map((listing) => [listing.id, listing]))
  return ids.map((id) => {
    const listing = byId.get(id)
    if (!listing) return "One card is hidden, because its listing was deleted."
    return `One card is hidden, because ${listing.title} is ${listing.status === "closed" ? "closed" : "a draft"}.`
  })
}
