import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput, categoryChangeInput, featuredChangeInput, statusChangeInput } from "@/lib/api/bulk-change-input"
import { withoutType, type BulkChange, type BulkRecordChange } from "@/lib/bulk-change"
import type { CustomSection } from "@/lib/directory/custom-fields"
import type { ListingViewRange } from "@/lib/directory/listing-sort"
import { POST_COVER_SHAPES, type PostContent } from "@/lib/posts/post-content"
import {
  MAX_POST_CARD_TITLE,
  MAX_POST_SEO_DESCRIPTION,
  MAX_POST_SEO_TITLE,
  MAX_POST_SUMMARY,
  MAX_POST_TITLE,
} from "@/lib/posts/post-limits"
import { cleanPostDocument, postDocumentPeopleIds } from "@/lib/posts/post-blocks"
import type { PublicPersonCard } from "@/lib/directory-people/person-card"
import type { LinkTarget } from "@/lib/posts/own-links"
import type { PostKind } from "@/lib/posts/post-kinds"
import { POST_SORT_COLUMNS, type PostSortColumn } from "@/lib/posts/post-sort"
import { DRAFT_STAGES, POST_TABS, type DraftStage, type PostTab } from "@/lib/posts/post-stages"
import { POST_SHOWS, type PostGap, type PostShow } from "@/lib/posts/post-upkeep"
import { siteDay } from "@/lib/posts/site-day"
import { POST_VIEW_SPANS, type PostViews, type PostViewSpan } from "@/lib/posts/post-views"
import { now } from "@/server/auth/security"
import { listCustomSections } from "@/server/directory/custom-sections"
import { siteTimeZone } from "@/server/directory/settings"
import { pickedPeople, type PickedPerson } from "@/server/directory-people/listing-people"
import { peopleCardsInPost } from "@/server/directory-people/post-people"
import { adminGet, adminPost } from "@/server/guards"
import { readPostViews } from "@/server/posts/addresses"
import { readFromPlaces, type FromPlaces } from "@/server/posts/from-places"
import { listPostKinds } from "@/server/posts/kinds"
import { findPostTemplate } from "@/server/posts/templates"
import { newsletterCanSend } from "@/server/newsletter/sign-ups"
import { readerSiteUrl, searchLinkTargets } from "@/server/posts/own-links"
import { postPinChoices, setPostPin, type PostPinChoice } from "@/server/posts/pins"
import {
  countPostsByStage,
  createPost,
  deletePosts,
  duplicatePost,
  findPostContent,
  listingChoicesForBody,
  listPosts,
  searchListingChoices,
  type ListingChoice,
  type PostSummary,
  type PostWithContent,
} from "@/server/posts/posts"
import { readPostPreview, type PostPreview } from "@/server/posts/preview"
import {
  filePostsUnderCategory,
  markPostChecked,
  savePostContent,
  savePostPlacement,
  setPostsFeatured,
  setPostsKind,
  setPostsStatus,
  setPostStage,
  throwAwayPending,
  updatePublishedPost,
  type PostPlacement,
  type PostsStatusChange,
} from "@/server/posts/publishing"
import { seriesChoices } from "@/server/posts/series"
import { postsNeedingYou, postsToShow, readPostUpkeep, unreachableIn } from "@/server/posts/upkeep"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type { FromPlaces, LinkTarget, ListingChoice, PostPinChoice, PostPreview, PostsStatusChange, PostSummary, PostViews }

/**
 * The doors of the Posts row and the open post. All admin-only, and
 * all work on the site the admin has open, read on the server rather than sent
 * by the page. The server's refusals are sentences about what the admin typed,
 * so they pass through.
 */
export const getPostErrorMessage = getListingErrorMessage

const idInput = z.string().min(1).max(36)
const thisPost = z.object({ id: idInput })

/** A row of the list, with what a Ready or Published one needs. */
export type PostListRow = PostSummary & { gaps: PostGap[]; timeToCheck: boolean }

export type PostsPage = {
  posts: PostListRow[]
  total: number
  page: number
  pageSize: number
  /** How many posts each tab holds, with the same search and filters. */
  counts: Record<PostTab, number>
  /** The site's own day, which "Featured until" is read against. */
  today: string
}

export type PostsPageInput = {
  search?: string
  tab?: PostTab
  kindId?: string
  categoryId?: string
  seriesId?: string
  show?: PostShow
  sort?: PostSortColumn
  direction?: "asc" | "desc"
  days?: ListingViewRange
  page?: number
  limit?: number
}

const loadPostsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      kindId: idInput.optional(),
      categoryId: idInput.optional(),
      seriesId: idInput.optional(),
      show: z.enum(POST_SHOWS).optional(),
      days: z.union([z.literal("all"), z.literal(7), z.literal(30), z.literal(365)]).optional(),
      tab: z.enum(POST_TABS).optional(),
      sort: z.enum(POST_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<PostsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const { show, days, tab = "published", ...filters } = data
    const upkeep = await readPostUpkeep(site)
    const only = show ? await postsToShow(site, show, undefined, undefined, upkeep) : undefined
    const needing = postsNeedingYou(upkeep).filter((id) => !only || only.includes(id))
    const paged = { ...filters, needing, viewDays: days, limit: pageSize, offset: (page - 1) * pageSize }
    const [{ posts, total }, counts, needsYou, timeZone] = await Promise.all([
      listPosts(site, tab === "needs-you" ? { ...paged, only: needing } : { ...paged, only, stage: tab }),
      countPostsByStage(site, { ...filters, only }),
      countPostsByStage(site, { ...filters, only: needing }),
      siteTimeZone(site),
    ])
    const needs = new Map(upkeep.map((post) => [post.id, post]))
    return {
      posts: posts.map((post) => ({
        ...post,
        gaps: needs.get(post.id)?.gaps ?? [],
        timeToCheck: needs.get(post.id)?.timeToCheck ?? false,
      })),
      total,
      page,
      pageSize,
      counts: { ...counts, "needs-you": needsYou.published + needsYou.ready },
      today: siteDay(timeZone, now()),
    }
  })

export function loadPostsPage(input: PostsPageInput) {
  return loadPostsPageFn({ data: input })
}

/** Everything the open post's panel, its big window and its ⋮ draw. */
export type PostForEdit = PostWithContent & {
  /** The listings on its cards, drafts and deleted ones told apart by being there or not. */
  listings: ListingChoice[]
  /** The people on its cards, told apart the same way. */
  people: PickedPerson[]
  /** What its words point at that readers can't reach. */
  unreachable: { hiddenListingIds: string[]; brokenLinks: string[] }
  pins: PostPinChoice[]
  kinds: PostKind[]
  series: { id: string; title: string }[]
  sections: CustomSection[]
  today: string
  /** The published date as the site's own day, "2026-12-29". */
  publishedDay: string | null
  /** Nobody has looked at it in a year (Part 31). */
  timeToCheck: boolean
  /** Where readers find the site, for the link to the post's page. */
  siteUrl: string
}

const loadPostForEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(thisPost)
  .handler(async ({ data, context }): Promise<PostForEdit | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const found = await findPostContent(site, data.id)
    if (!found) return null
    const [listings, people, unreachable, pins, kinds, series, sections, timeZone, upkeep, siteUrl] = await Promise.all([
      listingChoicesForBody(site, found.working.body),
      pickedPeople(site, postDocumentPeopleIds(found.working.body)),
      unreachableIn(site, found.working.body),
      postPinChoices(site, data.id),
      listPostKinds(site),
      seriesChoices(site),
      listCustomSections(site, undefined, "post"),
      siteTimeZone(site),
      readPostUpkeep(site, undefined, undefined, [data.id]),
      readerSiteUrl(site),
    ])
    return {
      ...found,
      siteUrl,
      timeToCheck: upkeep[0]?.timeToCheck ?? false,
      listings,
      people,
      unreachable,
      pins,
      kinds,
      series,
      sections,
      today: siteDay(timeZone, now()),
      publishedDay: found.post.publishedAt ? siteDay(timeZone, found.post.publishedAt) : null,
    }
  })

export function loadPostForEdit(id: string) {
  return loadPostForEditFn({ data: { id } })
}

type PostPreviewLoad = PostPreview & { signUp: { humanCheckSiteKey: null } | null; people: PublicPersonCard[] }

const loadPreviewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(thisPost)
  .handler(async ({ data, context }): Promise<PostPreviewLoad | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [page, canSend] = await Promise.all([readPostPreview(site, data.id), newsletterCanSend(site)])
    if (!page) return null
    return {
      ...page,
      // The box is drawn and takes nothing, so it needs no human check.
      signUp: canSend ? { humanCheckSiteKey: null } : null,
      people: await peopleCardsInPost(site, page.post.body, async () => true),
    }
  })

/** A post as readers will see it, the waiting change included. */
export function loadPostPreview(id: string) {
  return loadPreviewFn({ data: { id } })
}

const createPostFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      title: z.string().min(1).max(MAX_POST_TITLE),
      stage: z.enum(DRAFT_STAGES).optional(),
      templateId: idInput.optional(),
    })
  )
  .handler(async ({ data: { templateId, ...input }, context }): Promise<{ id: string }> => {
    const site = await workspaceIdForRequest(context.user.id)
    const template = templateId ? await findPostTemplate(site, templateId) : null
    if (templateId && !template) throw new Error("That template no longer exists. Pick another one.")
    const { id } = await createPost(site, { ...input, body: template?.body })
    return { id }
  })

export function saveNewPost(input: { title: string; stage?: DraftStage; templateId?: string }) {
  return createPostFn({ data: input })
}

const duplicatePostFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(thisPost)
  .handler(async ({ data, context }) => duplicatePost(await workspaceIdForRequest(context.user.id), data.id))

export function copyPost(id: string) {
  return duplicatePostFn({ data: { id } })
}

const contentInput = z.object({
  title: z.string().min(1).max(MAX_POST_TITLE).optional(),
  slug: z.string().max(160).optional(),
  // Two trees whose rule is "keep only what is allowed", which the server's
  // cleaners say better than a schema.
  body: z.unknown().optional(),
  customValues: z.unknown().optional(),
  summary: z.string().max(MAX_POST_SUMMARY).optional(),
  coverImage: z.string().max(600).optional(),
  coverCredit: z.string().max(200).optional(),
  coverCreditUrl: z.string().max(600).optional(),
  coverFocusX: z.number().optional(),
  coverFocusY: z.number().optional(),
  coverShape: z.enum(POST_COVER_SHAPES).optional(),
  coverVideo: z.string().max(300).optional(),
  categoryIds: z.array(idInput).max(50).optional(),
  kindId: idInput.nullable().optional(),
  cardTitle: z.string().max(MAX_POST_CARD_TITLE).optional(),
  seoTitle: z.string().max(MAX_POST_SEO_TITLE).optional(),
  seoDescription: z.string().max(MAX_POST_SEO_DESCRIPTION).optional(),
})

/** What a save changes on the open post besides its words. A part nothing changed is null. */
export type PostSaved = {
  waiting: boolean
  unreachable: PostForEdit["unreachable"] | null
  /** The categories it can be first in, read again when a draft's change. */
  pins: PostPinChoice[] | null
}

const saveContentFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, content: contentInput }))
  .handler(async ({ data, context }): Promise<PostSaved> => {
    const site = await workspaceIdForRequest(context.user.id)
    const saved = await savePostContent(site, data.id, data.content)
    // Read again with the words, so the amber lines go as soon as a card or a link is fixed.
    const unreachable = data.content.body === undefined ? null : await unreachableIn(site, cleanPostDocument(data.content.body))
    const pins = data.content.categoryIds === undefined ? null : await postPinChoices(site, data.id)
    return { ...saved, unreachable, pins }
  })

/** Saves what was typed. On a published post it waits for Update, and `waiting` says so. */
export function savePost(id: string, content: Partial<PostContent>) {
  return saveContentFn({ data: { id, content } })
}

const updateLiveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, smallFix: z.boolean() }))
  .handler(async ({ data, context }): Promise<{ pins: PostPinChoice[] }> => {
    const site = await workspaceIdForRequest(context.user.id)
    await updatePublishedPost(site, data.id, { smallFix: data.smallFix })
    return { pins: await postPinChoices(site, data.id) }
  })

/** Update puts the waiting change up. A small fix leaves the Updated date alone. */
export function putPostUpdateUp(id: string, options: { smallFix: boolean }) {
  return updateLiveFn({ data: { id, ...options } })
}

const throwAwayFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(thisPost)
  .handler(async ({ data, context }) => throwAwayPending(await workspaceIdForRequest(context.user.id), data.id))

export function throwAwayPostChanges(id: string) {
  return throwAwayFn({ data: { id } })
}

const statusFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput, status: z.enum(["draft", "published"]) }))
  .handler(async ({ data, context }): Promise<PostsStatusChange> =>
    setPostsStatus(await workspaceIdForRequest(context.user.id), data.ids, data.status)
  )

/** Publishes or takes down, one post or a selection. */
export function changePostsStatus(ids: string[], status: "draft" | "published") {
  return statusFn({ data: { ids, status } })
}

const stageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, stage: z.enum(DRAFT_STAGES) }))
  .handler(async ({ data, context }) =>
    setPostStage(await workspaceIdForRequest(context.user.id), data.id, data.stage)
  )

export function movePostToStage(id: string, stage: DraftStage) {
  return stageFn({ data: { id, stage } })
}

const dayInput = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const yearDayInput = z.string().regex(/^\d{2}-\d{2}$/)

const placementFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      placement: z.object({
        featured: z.boolean().optional(),
        featuredUntil: dayInput.nullable().optional(),
        featuredFromDay: yearDayInput.nullable().optional(),
        featuredToDay: yearDayInput.nullable().optional(),
        keepOffHome: z.boolean().optional(),
        publishedDay: dayInput.optional(),
      }),
    })
  )
  .handler(async ({ data, context }) =>
    savePostPlacement(await workspaceIdForRequest(context.user.id), data.id, data.placement)
  )

/** Where a post shows and when it went out. Works at once, with no Update. */
export function savePostPlace(id: string, placement: PostPlacement) {
  return placementFn({ data: { id, placement } })
}

const pinFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, categoryId: idInput, pinned: z.boolean() }))
  .handler(async ({ data, context }) =>
    setPostPin(await workspaceIdForRequest(context.user.id), data.id, data.categoryId, data.pinned)
  )

export function pinPost(id: string, categoryId: string, pinned: boolean) {
  return pinFn({ data: { id, categoryId, pinned } })
}

const checkedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(thisPost)
  .handler(async ({ data, context }) => markPostChecked(await workspaceIdForRequest(context.user.id), data.id))

/** "Still right": clears Time to check again for a year. */
export function markPostStillRight(id: string) {
  return checkedFn({ data: { id } })
}

const viewsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({ id: idInput, days: z.union([z.literal(POST_VIEW_SPANS[0]), z.literal(30), z.literal(365)]) })
  )
  .handler(async ({ data, context }): Promise<PostViews> =>
    readPostViews(await workspaceIdForRequest(context.user.id), data.id, data.days)
  )

export function loadPostViews(id: string, days: PostViewSpan) {
  return viewsFn({ data: { id, days } })
}

const fromPlacesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ listingIds: z.array(idInput).max(500) }))
  .handler(async ({ data, context }): Promise<FromPlaces> =>
    readFromPlaces(await workspaceIdForRequest(context.user.id), data.listingIds)
  )

/** Photos and categories a post can take from the places on its cards. */
export function loadFromPlaces(listingIds: string[]) {
  return fromPlacesFn({ data: { listingIds } })
}

const linkTargetsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ search: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<LinkTarget[]> =>
    searchLinkTargets(await workspaceIdForRequest(context.user.id), data.search)
  )

/** This site's pages with these words in their name, for the Link box. */
export function findLinkTargets(search: string) {
  return linkTargetsFn({ data: { search } })
}

const deletePostsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }): Promise<{ done: string[]; kept: string[] }> =>
    deletePosts(await workspaceIdForRequest(context.user.id), data.ids)
  )

/** One request for the whole selection; the result counts honestly. */
export function removePosts(ids: string[]) {
  return deletePostsFn({ data: { ids } })
}

const searchListingChoicesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ search: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<ListingChoice[]> =>
    searchListingChoices(await workspaceIdForRequest(context.user.id), data.search)
  )

/** This site's listings matching a title, for the editor's card picker. */
export function findListingChoices(search: string) {
  return searchListingChoicesFn({ data: { search } })
}

const kindChangeInput = z.object({ kind: z.literal("postKind"), kindId: idInput.nullable() })

/** What Select can change on posts: the shared changes, and a kind. */
export type PostBulkChange = Exclude<BulkRecordChange, { kind: "type" }> | z.infer<typeof kindChangeInput>

/** One request for the whole selection, one field changed on every post in it, and an honest count back. */
const changePostsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids: bulkIdsInput,
      change: z.discriminatedUnion("kind", [
        statusChangeInput,
        categoryChangeInput,
        featuredChangeInput,
        kindChangeInput,
      ]),
    })
  )
  .handler(async ({ data: { ids, change }, context }): Promise<BulkChange> => {
    const site = await workspaceIdForRequest(context.user.id)
    switch (change.kind) {
      case "status":
        return setPostsStatus(site, ids, change.status)
      case "featured":
        return setPostsFeatured(site, ids, change.featured)
      case "postKind":
        return setPostsKind(site, ids, change.kindId)
      case "category":
        return filePostsUnderCategory(site, ids, change.categoryId, change.mode)
    }
  })

export function changePosts(ids: string[], change: PostBulkChange | BulkRecordChange): Promise<BulkChange> {
  return changePostsFn({ data: { ids, change: change.kind === "postKind" ? change : withoutType(change) } })
}
