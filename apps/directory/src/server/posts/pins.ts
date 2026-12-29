import { and, asc, eq, notInArray } from "drizzle-orm"

import { db, type CustomShellDb } from "@/server/db"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { categories, categoryRelationships } from "@/server/directory/schema"
import { POST_CONTENT_TYPE, postCategoryPins, sitePosts } from "@/server/posts/schema"

/**
 * The post pinned first under a category (task posts/01, Part 60). One pin for
 * each category, and only on a category the live post is in: one waiting for
 * Update has no page to be first on yet. A post taken down keeps its pin,
 * which shows nothing until it is back.
 */
export type PostPinChoice = {
  categoryId: string
  name: string
  pinned: boolean
  /** The other post a new pin here would replace. */
  replaces: string | null
}

export async function postPinChoices(
  workspaceId: string,
  postId: string,
  database: CustomShellDb = db
): Promise<PostPinChoice[]> {
  const rows = await database
    .select({
      categoryId: categories.id,
      name: categories.name,
      pinnedId: postCategoryPins.postId,
      pinnedTitle: sitePosts.title,
    })
    .from(categoryRelationships)
    .innerJoin(categories, eq(categories.id, categoryRelationships.categoryId))
    .leftJoin(postCategoryPins, eq(postCategoryPins.categoryId, categories.id))
    .leftJoin(sitePosts, eq(sitePosts.id, postCategoryPins.postId))
    .where(
      and(
        eq(categoryRelationships.workspaceId, workspaceId),
        eq(categoryRelationships.contentType, POST_CONTENT_TYPE),
        eq(categoryRelationships.contentId, postId)
      )
    )
    .orderBy(asc(categories.name), asc(categories.id))
  return rows.map((row) => ({
    categoryId: row.categoryId,
    name: row.name,
    pinned: row.pinnedId === postId,
    replaces: row.pinnedId && row.pinnedId !== postId ? row.pinnedTitle : null,
  }))
}

export async function setPostPin(
  workspaceId: string,
  postId: string,
  categoryId: string,
  pinned: boolean,
  database: CustomShellDb = db
): Promise<void> {
  const choices = await postPinChoices(workspaceId, postId, database)
  const choice = choices.find((row) => row.categoryId === categoryId)
  if (!choice) throw new Error("This post is not in that category any more.")
  if (pinned) {
    await database
      .insert(postCategoryPins)
      .values({ workspaceId, categoryId, postId })
      .onConflictDoUpdate({ target: postCategoryPins.categoryId, set: { postId } })
  } else {
    await database
      .delete(postCategoryPins)
      .where(and(eq(postCategoryPins.categoryId, categoryId), eq(postCategoryPins.postId, postId)))
  }
  clearPublicDirectoryCache(workspaceId)
}

/** Takes the post's pins off every category it has left. Run inside the save that moves it. */
export async function dropPinsOutside(tx: CustomShellDb, postId: string, categoryIds: string[]): Promise<void> {
  await tx
    .delete(postCategoryPins)
    .where(
      and(
        eq(postCategoryPins.postId, postId),
        categoryIds.length ? notInArray(postCategoryPins.categoryId, categoryIds) : undefined
      )
    )
}
