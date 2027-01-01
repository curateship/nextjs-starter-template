import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import type { BulkChange } from "@/lib/bulk-change"
import {
  FESTIVAL_SORT_COLUMNS,
  FESTIVAL_STATUSES,
  MAX_FESTIVAL_BODY,
  MAX_FESTIVAL_SUMMARY,
  MAX_FESTIVAL_TITLE,
  type FestivalSortColumn,
  type FestivalStatus,
} from "@/lib/events/festivals"
import {
  addEventsToFestival,
  createFestival,
  deleteFestivals,
  duplicateFestival,
  type EventFestival,
  type FestivalChoice,
  festivalChoices,
  type FestivalEvent,
  type FestivalEventChoice,
  festivalFilterCounts,
  type FestivalForEdit,
  type FestivalJoin,
  type FestivalSummary,
  findFestivalForEdit,
  listFestivals,
  matchingFestivalIds,
  searchEventsForFestival,
  setFestivalsStatus,
  takeEventOutOfFestival,
  updateFestival,
} from "@/server/events/festivals"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getEventErrorMessage } from "./events"

export type {
  EventFestival,
  FestivalChoice,
  FestivalEvent,
  FestivalEventChoice,
  FestivalForEdit,
  FestivalJoin,
  FestivalSummary,
}

/**
 * Admin → Events → Festivals (task events/38). Every door is admin only (Tyler,
 * 26 Dec 2026: "Only you") and works on the site the admin has open, read on
 * the server. The server's refusals are sentences about what the admin did, so
 * they pass through.
 */
export const getFestivalErrorMessage = getEventErrorMessage

export type FestivalsPage = {
  festivals: FestivalSummary[]
  total: number
  page: number
  pageSize: number
}

const idInput = z.string().min(1).max(36)
const statusInput = z.enum(FESTIVAL_STATUSES)

const loadFestivalsPageFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      search: z.string().max(120).optional(),
      status: statusInput.optional(),
      sort: z.enum(FESTIVAL_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<FestivalsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const { festivals, total } = await listFestivals(await workspaceIdForRequest(context.user.id), {
      search: data.search,
      status: data.status,
      sort: data.sort,
      direction: data.direction,
      limit: pageSize,
      offset: (page - 1) * pageSize,
    })
    return { festivals, total, page, pageSize }
  })

export function loadFestivalsPage(input: {
  search?: string
  status?: FestivalStatus
  sort?: FestivalSortColumn
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadFestivalsPageFn({ data: input })
}

const matchingInput = z.object({
  search: z.string().max(120).optional(),
  status: statusInput.optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => matchingFestivalIds(await workspaceIdForRequest(context.user.id), data))

/** Every festival these find, over all the pages. */
export function loadMatchingFestivals(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data, context }) => festivalFilterCounts(await workspaceIdForRequest(context.user.id), data))

/** How many festivals each of Filter's choices would leave. */
export function loadFestivalFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

const loadFestivalForEditFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<FestivalForEdit | null> => {
    return findFestivalForEdit(await workspaceIdForRequest(context.user.id), data.id)
  })

/** The open festival's whole load: its words and its events. */
export function loadFestivalForEdit(id: string) {
  return loadFestivalForEditFn({ data: { id } })
}

const loadFestivalChoicesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<FestivalChoice[]> => {
    return festivalChoices(await workspaceIdForRequest(context.user.id))
  })

/** Every festival on the site, for Select's "Add to a festival". */
export function loadFestivalChoices() {
  return loadFestivalChoicesFn()
}

const createFestivalFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ title: z.string().min(1).max(MAX_FESTIVAL_TITLE) }))
  .handler(async ({ data, context }): Promise<EventFestival> => {
    return createFestival(await workspaceIdForRequest(context.user.id), data)
  })

export function saveNewFestival(input: { title: string }) {
  return createFestivalFn({ data: input })
}

const updateFestivalFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      title: z.string().min(1).max(MAX_FESTIVAL_TITLE).optional(),
      slug: z.string().max(160).optional(),
      summary: z.string().max(MAX_FESTIVAL_SUMMARY).optional(),
      body: z.string().max(MAX_FESTIVAL_BODY).optional(),
      coverImage: z.string().max(600).optional(),
      status: statusInput.optional(),
      featured: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }): Promise<EventFestival> => {
    const { id, ...rest } = data
    return updateFestival(await workspaceIdForRequest(context.user.id), id, rest)
  })

export function saveFestival(input: {
  id: string
  title?: string
  slug?: string
  summary?: string
  body?: string
  coverImage?: string
  status?: FestivalStatus
  featured?: boolean
}) {
  return updateFestivalFn({ data: input })
}

const duplicateFestivalFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<EventFestival> => {
    return duplicateFestival(await workspaceIdForRequest(context.user.id), data.id)
  })

/** The words and the cover, as a draft with no events. */
export function copyFestival(id: string) {
  return duplicateFestivalFn({ data: { id } })
}

const setFestivalsStatusFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput, status: z.enum(FESTIVAL_STATUSES) }))
  .handler(async ({ data, context }): Promise<BulkChange> => {
    return setFestivalsStatus(await workspaceIdForRequest(context.user.id), data.ids, data.status)
  })

/** Publishes or unpublishes the ticked festivals, one request for all of them. */
export function changeFestivalsStatus(ids: string[], status: FestivalStatus) {
  return setFestivalsStatusFn({ data: { ids, status } })
}

const deleteFestivalsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: z.array(idInput).min(1).max(500) }))
  .handler(async ({ data, context }): Promise<{ done: string[]; kept: string[] }> => {
    return deleteFestivals(await workspaceIdForRequest(context.user.id), data.ids)
  })

/** One request for the whole selection; the result counts honestly. */
export function removeFestivals(ids: string[]) {
  return deleteFestivalsFn({ data: { ids } })
}

const searchFestivalEventsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ festivalId: idInput, query: z.string().max(120) }))
  .handler(async ({ data, context }): Promise<FestivalEventChoice[]> => {
    return searchEventsForFestival(await workspaceIdForRequest(context.user.id), data.festivalId, data.query)
  })

/** What "Add an event" lists. */
export function findFestivalEvents(festivalId: string, query: string) {
  return searchFestivalEventsFn({ data: { festivalId, query } })
}

const addFestivalEventsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      festivalId: idInput,
      eventIds: z.array(idInput).min(1).max(500),
      agreed: z.boolean().optional(),
      fromSelect: z.boolean().optional(),
    })
  )
  .handler(async ({ data, context }): Promise<FestivalJoin> => {
    const { festivalId, eventIds, ...options } = data
    return addEventsToFestival(await workspaceIdForRequest(context.user.id), festivalId, eventIds, options)
  })

/** Puts events in, or says what has to be agreed to first. */
export function joinFestival(input: {
  festivalId: string
  eventIds: string[]
  agreed?: boolean
  fromSelect?: boolean
}) {
  return addFestivalEventsFn({ data: input })
}

const removeFestivalEventFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ eventId: idInput }))
  .handler(async ({ data, context }): Promise<void> => {
    await takeEventOutOfFestival(await workspaceIdForRequest(context.user.id), data.eventId)
  })

/** Takes an event out of its festival. The event stays as it is. */
export function leaveFestival(eventId: string) {
  return removeFestivalEventFn({ data: { eventId } })
}
