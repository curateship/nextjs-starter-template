import { and, eq, ilike, inArray } from "drizzle-orm"

import { siteSearchPattern } from "@/lib/pages/site-search"
import { SERIES_POST_CHOICES } from "@/lib/posts/post-series"
import { postStageOf, type PostStage } from "@/lib/posts/post-stages"
import { db, type CustomShellDb } from "@/server/db"
import { newestPostsFirst, publishedPostsOnSite } from "@/server/posts/cards"
import { sitePosts } from "@/server/posts/schema"

/** A post as a line in a list somebody picks from. */
export type PostChoice = { id: string; title: string; stage: PostStage }

const choiceColumns = { id: sitePosts.id, title: sitePosts.title, status: sitePosts.status, stage: sitePosts.stage }

/** The published posts a home page row can be given, newest first (task posts/01, Part 57). */
export async function searchPublishedPosts(
  workspaceId: string,
  rawQuery: string,
  database: CustomShellDb = db
): Promise<PostChoice[]> {
  const query = rawQuery.trim()
  const rows = await database
    .select(choiceColumns)
    .from(sitePosts)
    .where(and(publishedPostsOnSite(workspaceId), query ? ilike(sitePosts.title, siteSearchPattern(query)) : undefined))
    .orderBy(...newestPostsFirst)
    .limit(SERIES_POST_CHOICES)
  return rows.map(({ status, stage, ...post }) => ({ ...post, stage: postStageOf({ status, stage }) }))
}

/** The posts a row was given, in its order. One taken down since says so, and a deleted one is gone. */
export async function postChoicesByIds(
  workspaceId: string,
  ids: string[],
  database: CustomShellDb = db
): Promise<PostChoice[]> {
  if (!ids.length) return []
  const rows = await database
    .select(choiceColumns)
    .from(sitePosts)
    .where(and(eq(sitePosts.workspaceId, workspaceId), inArray(sitePosts.id, ids)))
  const byId = new Map(rows.map(({ status, stage, ...post }) => [post.id, { ...post, stage: postStageOf({ status, stage }) }]))
  return ids.flatMap((id) => byId.get(id) ?? [])
}
