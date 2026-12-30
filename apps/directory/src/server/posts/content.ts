import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm"
import type { PgUpdateSetSource } from "drizzle-orm/pg-core"

import { cleanCustomValues, type CustomSection } from "@/lib/directory/custom-fields"
import { readVideoLink, videoLinkProblem } from "@/lib/notes/video-links"
import {
  cleanCredit,
  cleanPostDocument,
  postDocumentLinks,
  postDocumentListingIds,
  postDocumentPeopleIds,
} from "@/lib/posts/post-blocks"
import { POST_CONTENT_KEYS, readCoverShape, type PostContent } from "@/lib/posts/post-content"
import { postFirstSentence } from "@/lib/posts/first-sentence"
import {
  MAX_POST_CARD_TITLE,
  MAX_POST_SEO_DESCRIPTION,
  MAX_POST_SEO_TITLE,
  MAX_POST_SUMMARY,
  MAX_POST_TITLE,
} from "@/lib/posts/post-limits"
import { readMinutes } from "@/lib/posts/read-time"
import { now } from "@/server/auth/security"
import type { CustomShellDb } from "@/server/db"
import { categoryIdsFor, setContentCategories } from "@/server/directory/content-categories"
import { listCustomSections } from "@/server/directory/custom-sections"
import { recordAddressChange } from "@/server/directory/old-addresses"
import { categories } from "@/server/directory/schema"
import { setPostPeople } from "@/server/directory-people/post-people"
import { requireFreeSlug } from "@/server/directory/slug-rules"
import { takePostAddress } from "@/server/posts/addresses"
import { requirePostKind } from "@/server/posts/kinds"
import { dropPinsOutside } from "@/server/posts/pins"
import { POST_CONTENT_TYPE, sitePosts, type PostRow } from "@/server/posts/schema"

/**
 * What a post says, read and written in one place (task posts/01, Part 4).
 *
 * The same content lives in two places: the columns readers see, and
 * `pending`, which holds only the parts of a published post that were changed
 * and not put up yet. Both are cleaned by `cleanPostContent`, so a waiting
 * change can never hold something the live post would refuse.
 */

export const POST_NOUN = { one: "post", many: "posts" }
export const POST_IS_GONE = "That post no longer exists."

/** The title and the cover as last typed: a change waiting on a published post included. */
export const typedTitle = sql<string>`coalesce(${sitePosts.pending}->>'title', ${sitePosts.title})`
export const typedCover = sql<string>`coalesce(${sitePosts.pending}->>'coverImage', ${sitePosts.coverImage})`

/** Content as it arrives from a form: any part of it, not trusted yet. */
export type PostContentInput = {
  [Key in keyof PostContent]?: Key extends "body" | "customValues" ? unknown : PostContent[Key]
}

/** Whether another post is live or drafted at this address. */
export async function postSlugIsTaken(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
): Promise<boolean> {
  const [row] = await database
    .select({ id: sitePosts.id })
    .from(sitePosts)
    .where(
      and(
        eq(sitePosts.workspaceId, workspaceId),
        eq(sitePosts.slug, slug),
        exceptId ? ne(sitePosts.id, exceptId) : undefined
      )
    )
    .limit(1)
  return Boolean(row)
}

export function cleanPostTitle(raw: string): string {
  const title = raw.trim().slice(0, MAX_POST_TITLE)
  if (!title) throw new Error("A post needs a title.")
  return title
}

function percent(value: number): number {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 50
}

/** This site's own categories among the ones asked for, sorted. */
async function ownCategoryIds(workspaceId: string, wanted: string[], database: CustomShellDb): Promise<string[]> {
  const ids = [...new Set(wanted)].slice(0, 50)
  if (!ids.length) return []
  const rows = await database
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.workspaceId, workspaceId), inArray(categories.id, ids)))
  return rows.map((row) => row.id).sort()
}

/** Only what a post may hold, for the parts that were sent. An address is checked for its shape here and for being free where it is written. */
export async function cleanPostContent(
  workspaceId: string,
  input: PostContentInput,
  database: CustomShellDb
): Promise<Partial<PostContent>> {
  const out: Partial<PostContent> = {}
  if (input.title !== undefined) out.title = cleanPostTitle(input.title)
  if (input.slug !== undefined) out.slug = input.slug.trim()
  if (input.body !== undefined) out.body = cleanPostDocument(input.body)
  if (input.summary !== undefined) out.summary = input.summary.trim().slice(0, MAX_POST_SUMMARY)
  if (input.coverImage !== undefined) out.coverImage = input.coverImage.trim().slice(0, 600)
  if (input.coverCredit !== undefined || input.coverCreditUrl !== undefined) {
    const { credit, creditUrl } = cleanCredit(input.coverCredit, input.coverCreditUrl)
    out.coverCredit = credit
    out.coverCreditUrl = creditUrl
  }
  if (input.coverFocusX !== undefined) out.coverFocusX = percent(input.coverFocusX)
  if (input.coverFocusY !== undefined) out.coverFocusY = percent(input.coverFocusY)
  if (input.coverShape !== undefined) out.coverShape = readCoverShape(input.coverShape)
  if (input.coverVideo !== undefined) {
    const typed = input.coverVideo.trim()
    const video = typed ? readVideoLink(typed) : null
    if (typed && !video) throw new Error(videoLinkProblem(typed))
    out.coverVideo = video?.url ?? ""
  }
  if (input.categoryIds !== undefined) out.categoryIds = await ownCategoryIds(workspaceId, input.categoryIds, database)
  if (input.kindId !== undefined) out.kindId = await requirePostKind(workspaceId, input.kindId, database)
  if (input.customValues !== undefined) {
    out.customValues = cleanCustomValues(await listCustomSections(workspaceId, database, "post"), input.customValues)
  }
  if (input.cardTitle !== undefined) out.cardTitle = input.cardTitle.trim().slice(0, MAX_POST_CARD_TITLE)
  if (input.seoTitle !== undefined) out.seoTitle = input.seoTitle.trim().slice(0, MAX_POST_SEO_TITLE)
  if (input.seoDescription !== undefined) {
    out.seoDescription = input.seoDescription.trim().slice(0, MAX_POST_SEO_DESCRIPTION)
  }
  return out
}

/** The content readers see. */
export function livePostContent(row: PostRow, categoryIds: string[], sections: CustomSection[]): PostContent {
  return {
    title: row.title,
    slug: row.slug,
    body: cleanPostDocument(row.body),
    summary: row.summary,
    coverImage: row.coverImage,
    coverCredit: row.coverCredit,
    coverCreditUrl: row.coverCreditUrl,
    coverFocusX: row.coverFocusX,
    coverFocusY: row.coverFocusY,
    coverShape: readCoverShape(row.coverShape),
    coverVideo: row.coverVideo,
    categoryIds: [...categoryIds].sort(),
    kindId: row.kindId,
    customValues: cleanCustomValues(sections, row.customValues),
    cardTitle: row.cardTitle,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
  }
}

/**
 * The change waiting on a published post, or null. It was cleaned on its way
 * in; the words and the fields are cleaned again, as a post's own are, because
 * what is allowed may have changed since.
 */
export function readPendingContent(value: unknown, sections: CustomSection[]): Partial<PostContent> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null
  const raw = value as Partial<PostContent>
  const pending: Partial<PostContent> = {}
  for (const key of POST_CONTENT_KEYS) {
    if (raw[key] !== undefined) Object.assign(pending, { [key]: raw[key] })
  }
  if (pending.body) pending.body = cleanPostDocument(pending.body)
  if (pending.customValues) pending.customValues = cleanCustomValues(sections, pending.customValues)
  if (pending.coverShape) pending.coverShape = readCoverShape(pending.coverShape)
  return Object.keys(pending).length ? pending : null
}

/** Only the parts of `next` that are not what the live post already says, or null when there are none. */
export function contentThatDiffers(live: PostContent, next: Partial<PostContent>): Partial<PostContent> | null {
  const differs: Partial<PostContent> = {}
  for (const key of POST_CONTENT_KEYS) {
    if (next[key] === undefined || JSON.stringify(next[key]) === JSON.stringify(live[key])) continue
    Object.assign(differs, { [key]: next[key] })
  }
  return Object.keys(differs).length ? differs : null
}

/** One post held for the rest of the transaction, with both sets of its content. Null when it is not on this site. */
export async function lockPost(workspaceId: string, id: string, tx: CustomShellDb) {
  const [row] = await tx
    .select()
    .from(sitePosts)
    .where(and(eq(sitePosts.id, id), eq(sitePosts.workspaceId, workspaceId)))
    .for("update")
  if (!row) return null
  const [categoryIds, sections] = await Promise.all([
    categoryIdsFor(workspaceId, POST_CONTENT_TYPE, id, tx),
    listCustomSections(workspaceId, tx, "post"),
  ])
  return {
    row,
    live: livePostContent(row, categoryIds, sections),
    pending: readPendingContent(row.pending, sections),
  }
}

export async function requireFreePostSlug(
  workspaceId: string,
  slug: string,
  exceptId: string | null,
  database: CustomShellDb
): Promise<void> {
  await requireFreeSlug(slug, (candidate) => postSlugIsTaken(workspaceId, candidate, exceptId, database), POST_NOUN)
}

/**
 * Puts cleaned content where readers see it: the post's columns, what is
 * worked out from its words, its categories, and the forward from its old
 * address. Run inside a transaction that holds the row.
 */
export async function writeLiveContent(
  tx: CustomShellDb,
  row: Pick<PostRow, "id" | "workspaceId" | "slug">,
  content: Partial<PostContent>,
  also: PgUpdateSetSource<typeof sitePosts> = {}
): Promise<PostRow> {
  const { categoryIds, body, ...columns } = content
  if (columns.slug !== undefined && columns.slug !== row.slug) {
    await requireFreePostSlug(row.workspaceId, columns.slug, row.id, tx)
  }
  const [updated] = await tx
    .update(sitePosts)
    .set({
      ...columns,
      ...(body
        ? {
            body,
            // Worked out on the way in, so a list never opens a whole article.
            readMinutes: readMinutes(body),
            firstSentence: postFirstSentence(body),
            links: postDocumentLinks(body),
            listingIds: postDocumentListingIds(body),
          }
        : {}),
      updatedAt: now(),
      ...also,
    })
    .where(and(eq(sitePosts.id, row.id), eq(sitePosts.workspaceId, row.workspaceId)))
    .returning()
  if (!updated) throw new Error(POST_IS_GONE)
  if (updated.slug !== row.slug) {
    await recordAddressChange(tx, row.workspaceId, "post", row.slug, updated.slug)
    await takePostAddress(tx, row.workspaceId, row.id, updated.slug)
  }
  if (body) await setPostPeople(tx, row.workspaceId, row.id, postDocumentPeopleIds(body))
  if (categoryIds) {
    await setContentCategories(row.workspaceId, POST_CONTENT_TYPE, row.id, categoryIds, tx)
    await dropPinsOutside(tx, row.id, categoryIds)
  }
  return updated
}

/**
 * Changes what is waiting on this site's posts after something it points at
 * went: a deleted category, a deleted kind, a deleted section of fields. A
 * change that then says nothing new is cleared.
 */
export async function rewritePendingContent(
  tx: CustomShellDb,
  workspaceId: string,
  change: (pending: Partial<PostContent>) => Partial<PostContent>
): Promise<void> {
  const waiting = await tx
    .select({ id: sitePosts.id })
    .from(sitePosts)
    .where(and(eq(sitePosts.workspaceId, workspaceId), isNotNull(sitePosts.pending)))
  for (const { id } of waiting) {
    const post = await lockPost(workspaceId, id, tx)
    if (!post?.pending) continue
    await tx
      .update(sitePosts)
      .set({ pending: contentThatDiffers(post.live, change(post.pending)) })
      .where(eq(sitePosts.id, id))
  }
}
