import { and, eq, inArray, sql } from "drizzle-orm"

import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import { postDocumentPeopleIds, type PostDocument } from "@/lib/posts/post-blocks"
import { db, type CustomShellDb } from "@/server/db"
import { peopleViewFor } from "@/server/directory-people/access"
import { peopleCardsByIds } from "@/server/directory-people/cards"
import { directoryPeople, directoryPostPeople } from "@/server/directory-people/schema"
import {
  newestPostsFirst,
  postCardColumns,
  postCards,
  publishedPostsOnSite,
  type PublicPostCard,
} from "@/server/posts/cards"
import { sitePosts } from "@/server/posts/schema"

/**
 * The people in posts (task people/01, Part 45). A post's words hold a
 * person's id and nothing else. `directory_post_people` lists them, written
 * with the words readers see, so a change waiting for Update is not in it and
 * a person's page never opens every post.
 */

/** Makes these the people of a post's live words. An id of another site's person, or of somebody deleted, is left out. */
export async function setPostPeople(
  tx: CustomShellDb,
  workspaceId: string,
  postId: string,
  personIds: string[]
): Promise<void> {
  await tx
    .delete(directoryPostPeople)
    .where(and(eq(directoryPostPeople.workspaceId, workspaceId), eq(directoryPostPeople.postId, postId)))
  if (!personIds.length) return
  const here = await tx
    .select({ id: directoryPeople.id })
    .from(directoryPeople)
    .where(and(eq(directoryPeople.workspaceId, workspaceId), inArray(directoryPeople.id, personIds)))
  if (here.length) {
    await tx.insert(directoryPostPeople).values(here.map(({ id }) => ({ postId, personId: id, workspaceId })))
  }
}

/** The cards a post's words point at, for a visitor. Nobody while the People page is closed to them. */
export async function peopleCardsInPost(
  siteId: string,
  body: PostDocument,
  isSignedIn: () => Promise<boolean>,
  database: CustomShellDb = db
): Promise<PublicPersonCard[]> {
  const ids = postDocumentPeopleIds(body)
  const view = ids.length ? await peopleViewFor(siteId, isSignedIn, database) : null
  return view ? peopleCardsByIds(siteId, ids, view, database) : []
}

const POSTS_ON_A_PAGE = 6

/** "Posts about Anna Lee": the newest published posts that hold their card. The caller asks first whether this visitor may open Posts. */
export async function postsAboutPerson(
  siteId: string,
  personId: string,
  database: CustomShellDb = db,
  at?: Date
): Promise<PublicPostCard[]> {
  const rows = await database
    .select(postCardColumns)
    .from(sitePosts)
    .where(
      and(
        publishedPostsOnSite(siteId),
        sql`exists (select 1 from directory_post_people held where held.post_id = ${sitePosts.id} and held.person_id = ${personId})`
      )
    )
    .orderBy(...newestPostsFirst)
    .limit(POSTS_ON_A_PAGE)
  return postCards(siteId, rows, database, at)
}
