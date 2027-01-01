import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { trackerDateInput, trackerDetailsShape } from "@/lib/city-tracker/tracker-input"
import {
  TRACKER_CATEGORIES_MAX,
  TRACKER_GAPS,
  TRACKER_NAME_MAX,
  TRACKER_PEOPLE_MAX,
  TRACKER_ADDRESS_MAX,
  TRACKER_STAGES,
  TRACKER_STATES,
  TRACKER_STATUSES,
  type TrackerGap,
  type TrackerStage,
  type TrackerState,
  type TrackerStatus,
} from "@/lib/city-tracker/tracker-fields"
import type { TrackerNeed } from "@/lib/city-tracker/tracker-needs"
import { TRACKER_SORT_COLUMNS, TRACKER_TABS, type TrackerSortColumn, type TrackerTab } from "@/lib/city-tracker/tracker-sort"
import type { StepBefore, TrackerStep } from "@/lib/city-tracker/tracker-timeline"
import { ALL_TAB, filledInput, oneTab, type OrAll } from "@/lib/directory/all-tab"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { LISTING_VIEW_RANGES, type ListingViewRange } from "@/lib/directory/listing-sort"
import { REQUEST_SORTS, type RequestSort, sortRequests } from "@/lib/directory/request-sort"
import { now } from "@/server/auth/security"
import {
  changeTrackerPlaces,
  createTrackerPlace,
  deleteTrackerPlaces,
  duplicateTrackerPlace,
  findTrackerPlace,
  listTrackerPlaces,
  matchingPlaceIds,
  publishTrackerPlace,
  trackerGapsOf,
  trackerFilterCounts,
  updateTrackerPlace,
  type TrackerArea,
  type TrackerBulkChange,
  type TrackerListing,
  type TrackerListRow,
  type TrackerPatch,
  type TrackerPlace,
} from "@/server/city-tracker/places"
import { closePlaceReports, openPlaceReports, type PlaceReport } from "@/server/city-tracker/place-reports"
import { peopleBehind } from "@/server/city-tracker/place-people"
import { placesLike, suggestBefore, type BeforeSuggestion, type SamePlace } from "@/server/city-tracker/same-place"
import {
  addStep,
  canPutBackTo,
  changeStanding,
  deleteStep,
  editStep,
  stepsOfPlaces,
  type HandStep,
  type StandingChange,
} from "@/server/city-tracker/steps"
import { stepsToday, trackerToday } from "@/server/city-tracker/status-now"
import { trackerTabs, type TrackerTabCounts } from "@/server/city-tracker/tracker-dashboard"
import { pickedPeople, type PickedPerson } from "@/server/directory-people/listing-people"
import { siteNeighbourhoods } from "@/server/directory-people/people"
import { listCategories } from "@/server/directory/categories"
import { listCustomSections } from "@/server/directory/custom-sections"
import { directorySettingsFor } from "@/server/directory/settings"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type {
  BeforeSuggestion,
  HandStep,
  PlaceReport,
  SamePlace,
  StandingChange,
  TrackerArea,
  TrackerBulkChange,
  TrackerListing,
  TrackerListRow,
  TrackerPatch,
  TrackerPlace,
  TrackerTabCounts,
}

/**
 * The City tracker dashboard's doors for places (task city-tracker/01). All
 * admin-only, and all work on the site the admin has open, read on the server
 * rather than sent by the page. The server's refusals are sentences, so they
 * pass through.
 */
export const getTrackerErrorMessage = getListingErrorMessage

const idInput = z.string().min(1).max(36)
const oneId = z.object({ id: idInput })

export type TrackerPlacesPage = {
  places: TrackerListRow[]
  /** Needs you, or Tips. Empty on the tabs that list places. */
  needs: TrackerNeed[]
  total: number
  page: number
  pageSize: number
  tabCounts: TrackerTabCounts
  /** For the Filter. Empty while the site has none picked. */
  neighbourhoods: TrackerArea[]
  /** The site's own day, which every date here is read against. */
  today: string
}

const loadPlacesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      tab: z.enum([...TRACKER_TABS, ALL_TAB]),
      filled: filledInput,
      q: z.string().max(200).optional(),
      status: z.enum(TRACKER_STATUSES).optional(),
      stage: z.enum(TRACKER_STAGES).optional(),
      kindId: idInput.optional(),
      neighbourhoodId: idInput.optional(),
      gap: z.enum(["any", ...TRACKER_GAPS]).optional(),
      views: z.union([z.literal("all"), z.number().int()]).optional(),
      sort: z.union([z.enum(TRACKER_SORT_COLUMNS), z.enum(REQUEST_SORTS)]).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<TrackerPlacesPage> => {
    const { tab, q, page = 1, limit: pageSize = 50, views, sort, direction, ...filters } = data
    const narrowing = { ...filters, search: q }
    const offset = (page - 1) * pageSize
    const site = await workspaceIdForRequest(context.user.id)
    const [{ counts: tabCounts, needs }, neighbourhoods, today] = await Promise.all([
      trackerTabs(site, narrowing),
      siteNeighbourhoods(site),
      trackerToday(site),
    ])
    const same = { page, pageSize, tabCounts, neighbourhoods, today }
    if (tab === "needs" || tab === "tips") {
      const list = needs.filter((need) => tab === "needs" || need.kind === "tip")
      const sorted = sortRequests(list, { sort: REQUEST_SORTS.find((each) => each === sort), direction })
      return { ...same, places: [], needs: sorted.slice(offset, offset + pageSize), total: list.length }
    }
    const found = await listTrackerPlaces(site, {
      ...narrowing,
      sort: TRACKER_SORT_COLUMNS.find((each) => each === sort),
      direction,
      state: oneTab(tab),
      views: LISTING_VIEW_RANGES.find((range) => range === views),
      limit: pageSize,
      offset,
    })
    return { ...same, ...found, needs: [] }
  })

export function loadTrackerPlacesPage(input: {
  tab: OrAll<TrackerTab>
  filled?: string
  q?: string
  status?: TrackerStatus
  stage?: TrackerStage
  kindId?: string
  neighbourhoodId?: string
  gap?: "any" | TrackerGap
  views?: ListingViewRange
  /** Needs you is sorted by a name or a wait, and the lists by their own columns. */
  sort?: TrackerSortColumn | RequestSort["sort"]
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadPlacesFn({ data: input })
}

const matchingInput = z.object({
  tab: z.enum([...TRACKER_STATES, ALL_TAB]),
  filled: filledInput,
  q: z.string().max(200).optional(),
  status: z.enum(TRACKER_STATUSES).optional(),
  stage: z.enum(TRACKER_STAGES).optional(),
  kindId: idInput.optional(),
  neighbourhoodId: idInput.optional(),
  gap: z.enum(["any", ...TRACKER_GAPS]).optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) =>
    matchingPlaceIds(await workspaceIdForRequest(context.user.id), { ...data, state: oneTab(tab), search: q })
  )

/** Every place these find, over all the pages. */
export function loadMatchingPlaces(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const areas = await siteNeighbourhoods(site)
    return trackerFilterCounts(site, { ...data, state: oneTab(tab), search: q, neighbourhoodIds: areas.map((area) => area.id) })
  })

/** How many places on this tab each of Filter's choices would leave. */
export function loadPlaceFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

export type TrackerPlaceForAdmin = {
  place: TrackerPlace
  /** Oldest first, with the closing the background job has not written yet. */
  steps: TrackerStep[]
  /** How it stood before a change made in the last 24 hours, which can still be put back without a trace. */
  putBack: StepBefore | null
  /** Every field the site has for places. The panel shows those of the place's kind. */
  sections: CustomSection[]
  neighbourhoods: TrackerArea[]
  /** Every category it can be filed under. The neighbourhoods have a line of their own. */
  categoryChoices: { id: string; name: string; parentId: string | null }[]
  gaps: TrackerGap[]
  /** The people behind it, drafts included. */
  people: PickedPerson[]
  /** Open reports that it hasn't closed. */
  reports: PlaceReport[]
  today: string
}

const loadPlaceFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }): Promise<TrackerPlaceForAdmin | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [place, steps, sections, neighbourhoods, categories, settings, reports, today] = await Promise.all([
      findTrackerPlace(site, data.id),
      stepsOfPlaces([data.id]),
      listCustomSections(site, undefined, "tracker"),
      siteNeighbourhoods(site),
      listCategories(site),
      directorySettingsFor(site),
      openPlaceReports(site, data.id),
      trackerToday(site),
    ])
    if (!place) return null
    const people = await pickedPeople(site, await peopleBehind(site, place.id))
    const own = steps.get(place.id) ?? []
    const apart = settings.neighbourhoodCategoryId
    return {
      place,
      steps: stepsToday(own, place.stored, today),
      putBack: canPutBackTo(own, now()),
      sections,
      neighbourhoods,
      categoryChoices: categories
        .filter(({ id, parentId }) => !apart || (id !== apart && parentId !== apart))
        .map(({ id, name, parentId }) => ({ id, name, parentId })),
      gaps: trackerGapsOf(place, neighbourhoods.length > 0),
      people,
      reports,
      today,
    }
  })

/** One place for the panel on the right. */
export function loadTrackerPlace(id: string) {
  return loadPlaceFn({ data: { id } })
}

const standingInput = z
  .object({
    status: z.enum(TRACKER_STATUSES),
    stage: z.enum(TRACKER_STAGES),
    cancelled: z.boolean(),
    date: trackerDateInput.nullable(),
    lastDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  })
  .partial()

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      name: z.string().max(TRACKER_NAME_MAX),
      address: z.string().max(TRACKER_ADDRESS_MAX).optional(),
      standing: standingInput.optional(),
      listingId: idInput.nullable().optional(),
      kindId: idInput.nullable().optional(),
    })
  )
  .handler(async ({ data, context }) =>
    createTrackerPlace(await workspaceIdForRequest(context.user.id), data, { userId: context.user.id })
  )

/** A new draft. Only a name is needed, or a listing to take one from. */
export function saveNewTrackerPlace(input: { name: string; address?: string; standing?: StandingChange; listingId?: string | null; kindId?: string | null }) {
  return createFn({ data: input })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      patch: z
        .object({
          ...trackerDetailsShape,
          slug: z.string().max(160),
          kindId: idInput.nullable(),
          neighbourhoodId: idInput.nullable(),
          categoryIds: z.array(idInput).max(TRACKER_CATEGORIES_MAX),
          listingId: idInput.nullable(),
          before: z.union([
            z.null(),
            z.object({ placeId: idInput }),
            z.object({ listingId: idInput }),
            z.object({ name: z.string().max(TRACKER_NAME_MAX) }),
          ]),
          personIds: z.array(idInput).max(TRACKER_PEOPLE_MAX),
        })
        .partial(),
    })
  )
  .handler(async ({ data, context }): Promise<{ slug: string }> => {
    const site = await workspaceIdForRequest(context.user.id)
    return updateTrackerPlace(site, data.id, data.patch)
  })

/** Saves only the fields that changed. */
export function saveTrackerPlace(id: string, patch: TrackerPatch) {
  return saveFn({ data: { id, patch } })
}

const standingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ change: standingInput }))
  .handler(async ({ data, context }) => changeStanding(await workspaceIdForRequest(context.user.id), data.id, data.change))

/** Moves its status, stage or date, and writes the timeline's step. */
export function saveTrackerStanding(id: string, change: StandingChange) {
  return standingFn({ data: { id, change } })
}

const handStep = z.object({
  status: z.enum(TRACKER_STATUSES),
  stage: z.enum(TRACKER_STAGES).nullable().optional(),
  cancelled: z.boolean().optional(),
})

const addStepFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ step: handStep.extend({ happened: trackerDateInput }) }))
  .handler(async ({ data, context }) => addStep(await workspaceIdForRequest(context.user.id), data.id, data.step))

export function addTrackerStep(id: string, step: HandStep) {
  return addStepFn({ data: { id, step } })
}

const editStepFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ stepId: idInput, patch: z.object({ happened: trackerDateInput, what: handStep.optional() }) }))
  .handler(async ({ data, context }) =>
    editStep(await workspaceIdForRequest(context.user.id), data.id, data.stepId, data.patch)
  )

export function saveTrackerStep(id: string, stepId: string, patch: { happened: HandStep["happened"]; what?: Omit<HandStep, "happened"> }) {
  return editStepFn({ data: { id, stepId, patch } })
}

const deleteStepFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ stepId: idInput }))
  .handler(async ({ data, context }) => deleteStep(await workspaceIdForRequest(context.user.id), data.id, data.stepId))

export function removeTrackerStep(id: string, stepId: string) {
  return deleteStepFn({ data: { id, stepId } })
}

const publishFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId)
  .handler(async ({ data, context }) => publishTrackerPlace(await workspaceIdForRequest(context.user.id), data.id))

export function publishDraftPlace(id: string) {
  return publishFn({ data: { id } })
}

const reportsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ decision: z.enum(["fixed", "dismissed"]) }))
  .handler(async ({ data, context }) =>
    closePlaceReports(await workspaceIdForRequest(context.user.id), data.id, data.decision, context.user.id)
  )

/** Answers every open "It hasn't closed" on this place at once. */
export function answerPlaceReports(id: string, decision: "fixed" | "dismissed") {
  return reportsFn({ data: { id, decision } })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId)
  .handler(async ({ data, context }) =>
    duplicateTrackerPlace(await workspaceIdForRequest(context.user.id), data.id, { userId: context.user.id })
  )

export function copyTrackerPlace(id: string) {
  return duplicateFn({ data: { id } })
}

const changeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids: bulkIdsInput,
      change: z.union([
        z.object({ kind: z.literal("state"), state: z.enum(TRACKER_STATES) }),
        z.object({ kind: z.literal("standing"), standing: standingInput.extend({ status: z.enum(TRACKER_STATUSES) }) }),
        z.object({ kind: z.literal("kind"), kindId: idInput.nullable() }),
        z.object({ kind: z.literal("neighbourhood"), neighbourhoodId: idInput.nullable() }),
      ]),
    })
  )
  .handler(async ({ data, context }) =>
    changeTrackerPlaces(await workspaceIdForRequest(context.user.id), data.ids, data.change)
  )

export function changeManyPlaces(ids: string[], change: TrackerBulkChange) {
  return changeFn({ data: { ids, change } })
}

export function setPlaceState(id: string, state: TrackerState) {
  return changeManyPlaces([id], { kind: "state", state })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => deleteTrackerPlaces(await workspaceIdForRequest(context.user.id), data.ids))

export function removeTrackerPlaces(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const likeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      name: z.string().max(TRACKER_NAME_MAX),
      address: z.string().max(TRACKER_ADDRESS_MAX),
      website: z.string().max(2000).optional(),
      exceptId: idInput.nullable(),
    })
  )
  .handler(async ({ data, context }) => placesLike(await workspaceIdForRequest(context.user.id), data, data.exceptId))

/** Places that look like the one being typed (Part 13). */
export function loadPlacesLike(typed: { name: string; address: string; website?: string }, exceptId: string | null = null) {
  return likeFn({ data: { ...typed, exceptId } })
}

const beforeFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }): Promise<BeforeSuggestion[]> => {
    const site = await workspaceIdForRequest(context.user.id)
    const place = await findTrackerPlace(site, data.id)
    return place ? suggestBefore(site, { id: place.id, address: place.address, listingId: place.listing?.id ?? null }) : []
  })

/** What may have been at this address before (Part 22). */
export function loadBeforeSuggestions(id: string) {
  return beforeFn({ data: { id } })
}
