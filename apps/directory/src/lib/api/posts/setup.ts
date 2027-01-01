import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { newTypeInput, typeIdInput, typeOrderInput } from "@/lib/api/directory/type-doors"
import { DIRECTORY_FRONT_PAGE_COUNT_MAX } from "@/lib/directory/front-page"
import type { ListingTypeColor } from "@/lib/directory/listing-types"
import type { PostKind } from "@/lib/posts/post-kinds"
import type { PostDocument } from "@/lib/posts/post-blocks"
import type { PostTemplate } from "@/lib/posts/post-templates"
import {
  MAX_TEMPLATE_NAME,
  MAX_POST_KIND_NAME,
  MAX_SERIES_INTRO,
  MAX_SERIES_POSTS,
  MAX_SERIES_TITLE,
} from "@/lib/posts/post-limits"
import {
  SERIES_SORT_COLUMNS,
  type PostSeriesRow,
  type SeriesForEdit,
  type SeriesJoin,
  type SeriesPostChoice,
  type SeriesSortColumn,
} from "@/lib/posts/post-series"
import {
  POST_LOOKS,
  POSTS_PAGE_LINE_MAX,
  POSTS_PAGE_NAME_MAX,
  type PostExtras,
  type PostSettings,
} from "@/lib/posts/post-settings"
import { saveSiteOrder } from "@/server/directory/site-order"
import { adminGet, adminPost } from "@/server/guards"
import { postChoicesByIds, searchPublishedPosts, type PostChoice } from "@/server/posts/choices"
import { createPostKind, deletePostKind, listPostKinds, updatePostKind } from "@/server/posts/kinds"
import {
  createPostTemplate,
  deletePostTemplate,
  duplicatePostTemplate,
  listPostTemplates,
  savePostAsTemplate,
  updatePostTemplate,
} from "@/server/posts/templates"
import {
  addPostsToSeries,
  createPostSeries,
  deletePostSeries,
  duplicatePostSeries,
  findSeriesForEdit,
  listPostSeries,
  orderSeriesPosts,
  searchPostsForSeries,
  seriesChoices,
  takePostOutOfSeries,
  updatePostSeries,
} from "@/server/posts/series"
import { readPostSettings, savePostSettings } from "@/server/posts/settings"
import { postKinds } from "@/server/posts/schema"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

/**
 * The doors of what stands around a site's posts: its series, kinds, starting
 * templates and how posts look to readers. All admin-only, on the site the admin
 * has open. The server's refusals are already sentences, so they pass through
 * `getPostErrorMessage`.
 */

const idInput = z.object({ id: z.string().min(1).max(36) })
const ids = z.array(z.string().min(1).max(36)).min(1).max(500)

// Series

const seriesPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      sort: z.enum(SERIES_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<SeriesPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const found = await listPostSeries(await workspaceIdForRequest(context.user.id), {
      ...data,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { ...found, page, pageSize }
  })

export type SeriesPage = { series: PostSeriesRow[]; total: number; page: number; pageSize: number }

export function loadSeriesPage(input: {
  search?: string
  sort?: SeriesSortColumn
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return seriesPageFn({ data: input })
}

const loadSeriesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idInput)
  .handler(async ({ data, context }): Promise<SeriesForEdit | null> =>
    findSeriesForEdit(await workspaceIdForRequest(context.user.id), data.id)
  )

export function loadSeriesForEdit(id: string) {
  return loadSeriesFn({ data: { id } })
}

const createSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ title: z.string().min(1).max(MAX_SERIES_TITLE) }))
  .handler(async ({ data, context }) => createPostSeries(await workspaceIdForRequest(context.user.id), data))

export function saveNewSeries(title: string) {
  return createSeriesFn({ data: { title } })
}

const updateSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    idInput.extend({
      title: z.string().min(1).max(MAX_SERIES_TITLE).optional(),
      slug: z.string().max(160).optional(),
      intro: z.string().max(MAX_SERIES_INTRO).optional(),
      coverImage: z.string().max(600).optional(),
    })
  )
  .handler(async ({ data: { id, ...input }, context }) =>
    updatePostSeries(await workspaceIdForRequest(context.user.id), id, input)
  )

export function saveSeries(input: { id: string; title?: string; slug?: string; intro?: string; coverImage?: string }) {
  return updateSeriesFn({ data: input })
}

const duplicateSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => duplicatePostSeries(await workspaceIdForRequest(context.user.id), data.id))

export function copySeries(id: string) {
  return duplicateSeriesFn({ data: { id } })
}

const deleteSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids }))
  .handler(async ({ data, context }) => deletePostSeries(await workspaceIdForRequest(context.user.id), data.ids))

export function removeSeries(seriesIds: string[]) {
  return deleteSeriesFn({ data: { ids: seriesIds } })
}

const orderSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput.extend({ postIds: z.array(z.string().min(1).max(36)).max(MAX_SERIES_POSTS) }))
  .handler(async ({ data, context }) =>
    orderSeriesPosts(await workspaceIdForRequest(context.user.id), data.id, data.postIds)
  )

export function saveSeriesOrder(id: string, postIds: string[]) {
  return orderSeriesFn({ data: { id, postIds } })
}

const joinSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput.extend({ postIds: ids, agreed: z.boolean().optional() }))
  .handler(async ({ data, context }): Promise<SeriesJoin> =>
    addPostsToSeries(await workspaceIdForRequest(context.user.id), data.id, data.postIds, { agreed: data.agreed })
  )

/** Adds posts to a series. One in another series answers "asks" first, and moves only with `agreed`. */
export function putPostsInSeries(id: string, postIds: string[], agreed = false) {
  return joinSeriesFn({ data: { id, postIds, agreed } })
}

const leaveSeriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ postId: z.string().min(1).max(36) }))
  .handler(async ({ data, context }) =>
    takePostOutOfSeries(await workspaceIdForRequest(context.user.id), data.postId)
  )

export function takePostFromSeries(postId: string) {
  return leaveSeriesFn({ data: { postId } })
}

const seriesPostsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idInput.extend({ search: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<SeriesPostChoice[]> =>
    searchPostsForSeries(await workspaceIdForRequest(context.user.id), data.id, data.search)
  )

export function findPostsForSeries(id: string, search: string) {
  return seriesPostsFn({ data: { id, search } })
}

// The home page row's own picks

const publishedPostsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ search: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<PostChoice[]> =>
    searchPublishedPosts(await workspaceIdForRequest(context.user.id), data.search)
  )

export function findPublishedPosts(search: string) {
  return publishedPostsFn({ data: { search } })
}

/** What a home page row of posts can be pointed at: the posts it was given, and the site's series. */
export type PostRowChoices = { posts: PostChoice[]; series: { id: string; title: string }[] }

const rowChoicesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ postIds: z.array(z.string().min(1).max(36)).max(DIRECTORY_FRONT_PAGE_COUNT_MAX) }))
  .handler(async ({ data, context }): Promise<PostRowChoices> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [posts, series] = await Promise.all([postChoicesByIds(site, data.postIds), seriesChoices(site)])
    return { posts, series }
  })

export function loadPostRowChoices(postIds: string[]) {
  return rowChoicesFn({ data: { postIds } })
}

export type { PostChoice }

// Types

const kindsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostKind[]> => listPostKinds(await workspaceIdForRequest(context.user.id)))

export function loadPostKinds() {
  return kindsFn()
}

const createKindFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(newTypeInput(MAX_POST_KIND_NAME))
  .handler(async ({ data, context }) => createPostKind(await workspaceIdForRequest(context.user.id), data))

export function saveNewPostKind(input: { name: string; color: ListingTypeColor }) {
  return createKindFn({ data: input })
}

const updateKindFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeIdInput.extend({ patch: newTypeInput(MAX_POST_KIND_NAME).extend({ slug: z.string().max(160) }).partial() }))
  .handler(async ({ data, context }) => updatePostKind(await workspaceIdForRequest(context.user.id), data.id, data.patch))

export function savePostKind(id: string, patch: { name?: string; color?: ListingTypeColor; slug?: string }) {
  return updateKindFn({ data: { id, patch } })
}

const orderKindsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeOrderInput)
  .handler(async ({ data, context }) => saveSiteOrder(postKinds, await workspaceIdForRequest(context.user.id), data.ids))

export function savePostKindOrder(ids: string[]) {
  return orderKindsFn({ data: { ids } })
}

const deleteKindFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(typeIdInput)
  .handler(async ({ data, context }) => deletePostKind(await workspaceIdForRequest(context.user.id), data.id))

export function removePostKind(id: string) {
  return deleteKindFn({ data: { id } })
}

// Templates

const templatesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostTemplate[]> => listPostTemplates(await workspaceIdForRequest(context.user.id)))

export function loadPostTemplates() {
  return templatesFn()
}

const templateName = z.string().min(1).max(MAX_TEMPLATE_NAME)

const createTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ name: templateName }))
  .handler(async ({ data, context }) => createPostTemplate(await workspaceIdForRequest(context.user.id), data))

export function saveNewPostTemplate(name: string) {
  return createTemplateFn({ data: { name } })
}

const postAsTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ postId: z.string().min(1).max(36), name: templateName }))
  .handler(async ({ data, context }) =>
    savePostAsTemplate(await workspaceIdForRequest(context.user.id), data.postId, data.name)
  )

/** "Save as a template": the post's headings and words, without its cards, photos and videos. */
export function saveTemplateFromPost(postId: string, name: string) {
  return postAsTemplateFn({ data: { postId, name } })
}

const updateTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput.extend({ name: templateName.optional(), body: z.unknown().optional() }))
  .handler(async ({ data: { id, ...input }, context }) =>
    updatePostTemplate(await workspaceIdForRequest(context.user.id), id, input)
  )

export function savePostTemplate(input: { id: string; name?: string; body?: PostDocument }) {
  return updateTemplateFn({ data: input })
}

const duplicateTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => duplicatePostTemplate(await workspaceIdForRequest(context.user.id), data.id))

export function copyPostTemplate(id: string) {
  return duplicateTemplateFn({ data: { id } })
}

const deleteTemplateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idInput)
  .handler(async ({ data, context }) => deletePostTemplate(await workspaceIdForRequest(context.user.id), data.id))

export function removePostTemplate(id: string) {
  return deleteTemplateFn({ data: { id } })
}

// How posts look to readers

const settingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<PostSettings> => readPostSettings(await workspaceIdForRequest(context.user.id)))

export function loadPostSettings() {
  return settingsFn()
}

const saveSettingsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      pageName: z.string().max(POSTS_PAGE_NAME_MAX).optional(),
      pageLine: z.string().max(POSTS_PAGE_LINE_MAX).optional(),
      lead: z.boolean().optional(),
      look: z.enum(POST_LOOKS).optional(),
      abovePlaces: z.boolean().optional(),
      extras: z.record(z.string(), z.boolean()).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<PostSettings> =>
    savePostSettings(await workspaceIdForRequest(context.user.id), data)
  )

export function savePostLook(input: Partial<Omit<PostSettings, "extras">> & { extras?: Partial<PostExtras> }) {
  return saveSettingsFn({ data: input })
}
