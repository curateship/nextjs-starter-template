import { and, asc, count, eq, max, ne, sql } from "drizzle-orm"

import { readListingTypeColor, type ListingTypeColor } from "@/lib/directory/listing-types"
import { slugFromTitle } from "@/lib/directory/slugs"
import { MAX_POST_KIND_NAME } from "@/lib/posts/post-limits"
import type { PostKind } from "@/lib/posts/post-kinds"
import { now, uuid } from "@/server/auth/security"
import { db, type CustomShellDb } from "@/server/db"
import { forgetAddressesOf, releaseAddress, saveKeepingOldAddress } from "@/server/directory/old-addresses"
import { clearPublicDirectoryCache } from "@/server/directory/public-cache"
import { firstFreeSlug, requireFreeSlug } from "@/server/directory/slug-rules"
import { postKinds, sitePosts } from "@/server/posts/schema"

/**
 * A site's kinds of post, such as News or Interview (task posts/01, Part 5),
 * the same shape as the kinds of job. Everything is scoped to one site: a
 * kind's id from another site is simply not found. A kind also has an address,
 * for its own public page (Part 55), and an old address forwards.
 */

const KIND_IS_GONE = "That kind no longer exists."
const KIND_NOUN = { one: "kind", many: "kinds" }

function cleanName(raw: string): string {
  const name = raw.trim().slice(0, MAX_POST_KIND_NAME).trim()
  if (!name) throw new Error("A kind needs a name.")
  return name
}

function thisKind(workspaceId: string, id: string) {
  return and(eq(postKinds.id, id), eq(postKinds.workspaceId, workspaceId))
}

function nameTaken(name: string) {
  return `This site already has a kind called ${name}.`
}

async function nameIsTaken(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: postKinds.id })
    .from(postKinds)
    .where(
      and(
        eq(postKinds.workspaceId, workspaceId),
        sql`lower(${postKinds.name}) = lower(${name})`,
        exceptId ? ne(postKinds.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

async function requireFreeName(workspaceId: string, name: string, exceptId: string | null, database: CustomShellDb) {
  if (await nameIsTaken(workspaceId, name, exceptId, database)) throw new Error(nameTaken(name))
}

async function slugIsTaken(workspaceId: string, slug: string, exceptId: string | null, database: CustomShellDb) {
  const [row] = await database
    .select({ id: postKinds.id })
    .from(postKinds)
    .where(
      and(
        eq(postKinds.workspaceId, workspaceId),
        eq(postKinds.slug, slug),
        exceptId ? ne(postKinds.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

/** Two admins naming a kind alike at once: the unique index refuses the second, in words. */
async function savingName<T>(name: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save()
  } catch (error) {
    // Drizzle wraps the database's own error, which carries the index's name.
    const said = error instanceof Error ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ""}` : ""
    if (said.includes("ux_post_kinds_workspace_name")) throw new Error(nameTaken(name))
    throw error
  }
}

/** The site's kinds in their order, each with how many posts have it, whatever their stage. */
export async function listPostKinds(workspaceId: string, database: CustomShellDb = db): Promise<PostKind[]> {
  const rows = await database
    .select({
      id: postKinds.id,
      name: postKinds.name,
      slug: postKinds.slug,
      color: postKinds.color,
      postCount: count(sitePosts.id),
      publishedCount: sql<number>`(count(*) filter (where ${sitePosts.status} = 'published'))::int`,
    })
    .from(postKinds)
    .leftJoin(sitePosts, eq(sitePosts.kindId, postKinds.id))
    .where(eq(postKinds.workspaceId, workspaceId))
    .groupBy(postKinds.id)
    // The id breaks ties, so two kinds never swap places between reads.
    .orderBy(asc(postKinds.displayOrder), asc(postKinds.name), asc(postKinds.id))
  return rows.map((row) => ({ ...row, color: readListingTypeColor(row.color) }))
}

export async function createPostKind(
  workspaceId: string,
  input: { name: string; color: ListingTypeColor },
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const name = cleanName(input.name)
  await requireFreeName(workspaceId, name, null, database)
  const [last] = await database
    .select({ order: max(postKinds.displayOrder) })
    .from(postKinds)
    .where(eq(postKinds.workspaceId, workspaceId))
  // A name with nothing an address can hold, like one in Chinese, still gets one.
  const slug = await firstFreeSlug(
    slugFromTitle(name) || "kind",
    (candidate) => slugIsTaken(workspaceId, candidate, null, database),
    KIND_NOUN
  )
  const at = now()
  const id = uuid()
  await savingName(name, () =>
    database.transaction(async (tx) => {
      await tx.insert(postKinds).values({
        id,
        workspaceId,
        name,
        slug,
        color: input.color,
        displayOrder: (last?.order ?? -1) + 1,
        createdAt: at,
        updatedAt: at,
      })
      await releaseAddress(tx, workspaceId, "post-kind", [slug])
    })
  )
  return { id }
}

export async function updatePostKind(
  workspaceId: string,
  id: string,
  input: { name?: string; color?: ListingTypeColor; slug?: string },
  database: CustomShellDb = db
): Promise<{ slug: string }> {
  const values: Partial<typeof postKinds.$inferInsert> = { updatedAt: now() }
  if (input.name !== undefined) {
    values.name = cleanName(input.name)
    await requireFreeName(workspaceId, values.name, id, database)
  }
  if (input.color !== undefined) values.color = input.color
  if (input.slug !== undefined) {
    values.slug = input.slug.trim()
    await requireFreeSlug(values.slug, (candidate) => slugIsTaken(workspaceId, candidate, id, database), KIND_NOUN)
  }
  const row = await savingName(values.name ?? "", () =>
    saveKeepingOldAddress(
      database,
      { siteId: workspaceId, kind: "post-kind", changesAddress: values.slug !== undefined },
      async (tx) => {
        const [before] = await tx.select({ slug: postKinds.slug }).from(postKinds).where(thisKind(workspaceId, id))
        return before?.slug ?? null
      },
      async (tx) => {
        const [updated] = await tx.update(postKinds).set(values).where(thisKind(workspaceId, id)).returning()
        return updated
      }
    )
  )
  if (!row) throw new Error(KIND_IS_GONE)
  clearPublicDirectoryCache(workspaceId)
  return { slug: row.slug }
}

/** A copy last in the list: the same colour and the first free "… copy" name. No post has it yet. */
export async function duplicatePostKind(
  workspaceId: string,
  id: string,
  database: CustomShellDb = db
): Promise<{ id: string }> {
  const [source] = await database.select().from(postKinds).where(thisKind(workspaceId, id)).limit(1)
  if (!source) throw new Error(KIND_IS_GONE)
  for (let number = 1; ; number += 1) {
    const ending = number === 1 ? " copy" : ` copy ${number}`
    const name = `${source.name.slice(0, MAX_POST_KIND_NAME - ending.length)}${ending}`
    if (await nameIsTaken(workspaceId, name, null, database)) continue
    return createPostKind(workspaceId, { name, color: readListingTypeColor(source.color) }, database)
  }
}

/** Deletes a kind. Its posts stay with none, which the foreign key does; a change waiting on one is told here. */
export async function deletePostKind(workspaceId: string, id: string, database: CustomShellDb = db): Promise<void> {
  // Loaded here, because content.ts checks a post's kind against this file.
  const { rewritePendingContent } = await import("@/server/posts/content")
  await database.transaction(async (tx) => {
    const [row] = await tx.delete(postKinds).where(thisKind(workspaceId, id)).returning({ slug: postKinds.slug })
    if (!row) throw new Error(KIND_IS_GONE)
    await forgetAddressesOf(tx, workspaceId, "post-kind", [row.slug])
    await rewritePendingContent(tx, workspaceId, (pending) =>
      pending.kindId === id ? { ...pending, kindId: null } : pending
    )
  })
  clearPublicDirectoryCache(workspaceId)
}

/** The kind's id when it is one of this site's, null for none, and a refusal in words for anything else. */
export async function requirePostKind(
  workspaceId: string,
  kindId: string | null,
  database: CustomShellDb = db
): Promise<string | null> {
  if (kindId === null) return null
  const [row] = await database
    .select({ id: postKinds.id })
    .from(postKinds)
    .where(thisKind(workspaceId, kindId))
    .limit(1)
  if (!row) throw new Error("That kind no longer exists. Pick another one.")
  return row.id
}
