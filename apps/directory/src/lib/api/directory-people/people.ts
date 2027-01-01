import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput, statusChangeInput } from "@/lib/api/bulk-change-input"
import { ALL_TAB, filledInput, oneTab, type OrAll } from "@/lib/directory/all-tab"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { LISTING_VIEW_RANGES, type ListingViewRange } from "@/lib/directory/listing-sort"
import { REQUEST_SORTS, type RequestSort, sortRequests } from "@/lib/directory/request-sort"
import {
  LEFT_REASONS,
  PERSON_AREAS_MAX,
  PERSON_EMAIL_MAX,
  PERSON_GAPS,
  PERSON_NAME_MAX,
  PERSON_ROLES_MAX,
  type LeftReason,
  type PersonGap,
} from "@/lib/directory-people/person-fields"
import { personDetailsShape, personPlaceInput, personPlacesInput } from "@/lib/directory-people/person-input"
import type { PersonFeaturedState } from "@/lib/directory-people/featured-people"
import type { PersonEvents } from "@/lib/directory-people/person-elsewhere"
import type { PersonNeed } from "@/lib/directory-people/person-needs"
import { PEOPLE_SORT_COLUMNS, PEOPLE_TABS, type PeopleSortColumn, type PeopleTab } from "@/lib/directory-people/person-sort"
import { wallClockAt } from "@/lib/events/event-time"
import { siteById } from "@/server/directory/public"
import { eventsAccessFor } from "@/server/events/public"
import { postsAccessFor, type PublicPostCard } from "@/server/posts/cards"
import { eventsOfPerson } from "@/server/directory-people/event-people"
import { postsAboutPerson } from "@/server/directory-people/post-people"
import { previewPerson, type PublicPersonPage } from "@/server/directory-people/public"
import { approvedPersonClaim } from "@/server/directory-people/claims"
import { personFeaturedState } from "@/server/directory-people/featured-people"
import { peopleNeedingYou } from "@/server/directory-people/needs"
import { isWaitingNeed } from "@/server/directory-people/tab-counts"
import {
  answerTakeDown,
  changePeople,
  createPerson,
  deletePeople,
  duplicatePerson,
  findPerson,
  gapsOf,
  listPeople,
  matchingPersonIds,
  peopleFilterCounts,
  peopleStatusCounts,
  publishPerson,
  putPersonBack,
  siteNeighbourhoods,
  takeDownRequestsFor,
  takePersonOffLists,
  updatePerson,
  type NewPerson,
  type PeopleBulkChange,
  type PersonArea,
  type PersonListRow,
  type PersonPatch,
  type PersonPlace,
  type PersonPlaceInput,
  type SitePerson,
  type TakeDownRequest,
} from "@/server/directory-people/people"
import { listCustomSections } from "@/server/directory/custom-sections"
import { adminGet, adminPost } from "@/server/guards"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type {
  PeopleBulkChange,
  PersonArea,
  PersonListRow,
  PersonPatch,
  PersonPlace,
  PersonPlaceInput,
  SitePerson,
  TakeDownRequest,
}

/**
 * The People dashboard's doors for people (task people/01). All admin-only,
 * and all work on the site the admin has open, read on the server rather than
 * sent by the page. The server's refusals are sentences, so they pass through.
 */
export const getPersonErrorMessage = getListingErrorMessage

const idInput = z.string().min(1).max(36)
const oneId = z.object({ id: idInput })

export type PeoplePage = {
  people: PersonListRow[]
  /** Needs you, or Waiting. Empty on the tabs that list people. */
  needs: PersonNeed[]
  total: number
  page: number
  pageSize: number
  /** How many each tab holds among what the search and Filter leave. */
  tabCounts: Record<PeopleTab, number>
}

const loadPeopleFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      tab: z.enum([...PEOPLE_TABS, ALL_TAB]),
      filled: filledInput,
      q: z.string().max(200).optional(),
      roleId: idInput.optional(),
      listingId: idInput.optional(),
      gap: z.enum(["any", ...PERSON_GAPS]).optional(),
      claimed: z.boolean().optional(),
      views: z.union([z.literal("all"), z.number().int()]).optional(),
      sort: z.union([z.enum(PEOPLE_SORT_COLUMNS), z.enum(REQUEST_SORTS)]).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<PeoplePage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const offset = (page - 1) * pageSize
    const site = await workspaceIdForRequest(context.user.id)
    const narrowing = { search: data.q, roleId: data.roleId, listingId: data.listingId, gap: data.gap, claimed: data.claimed, filled: data.filled }
    const [everyNeed, statuses] = await Promise.all([peopleNeedingYou(site), peopleStatusCounts(site, narrowing)])
    // What waits is searched by name. The filters are about people, so they leave it alone.
    const words = data.q?.trim().toLowerCase()
    const needs = everyNeed.filter((need) => !words || need.name.toLowerCase().includes(words))
    const waiting = needs.filter(isWaitingNeed)
    const tabCounts = { ...statuses, needs: needs.length, waiting: waiting.length }
    if (data.tab === "needs" || data.tab === "waiting") {
      const list = data.tab === "needs" ? needs : waiting
      const sorted = sortRequests(list, { sort: REQUEST_SORTS.find((each) => each === data.sort), direction: data.direction })
      return { people: [], needs: sorted.slice(offset, offset + pageSize), total: list.length, page, pageSize, tabCounts }
    }
    const views = LISTING_VIEW_RANGES.find((range) => range === data.views)
    const found = await listPeople(site, {
      ...narrowing,
      tab: oneTab(data.tab),
      views,
      sort: PEOPLE_SORT_COLUMNS.find((each) => each === data.sort),
      direction: data.direction,
      limit: pageSize,
      offset,
    })
    return { ...found, needs: [], page, pageSize, tabCounts }
  })

export function loadPeoplePage(input: {
  tab: OrAll<PeopleTab>
  filled?: string
  q?: string
  roleId?: string
  listingId?: string
  gap?: "any" | PersonGap
  claimed?: boolean
  views?: ListingViewRange
  /** Needs you is sorted by a name or a wait, and the lists by their own columns. */
  sort?: PeopleSortColumn | RequestSort["sort"]
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadPeopleFn({ data: input })
}

const matchingInput = z.object({
  tab: z.enum(["published", "draft", "left", ALL_TAB]),
  filled: filledInput,
  q: z.string().max(200).optional(),
  roleId: idInput.optional(),
  listingId: idInput.optional(),
  gap: z.enum(["any", ...PERSON_GAPS]).optional(),
  claimed: z.boolean().optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) =>
    matchingPersonIds(await workspaceIdForRequest(context.user.id), { ...data, tab: oneTab(tab), search: q })
  )

/** Everybody these find, over all the pages. */
export function loadMatchingPeople(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) =>
    peopleFilterCounts(await workspaceIdForRequest(context.user.id), { ...data, tab: oneTab(tab), search: q })
  )

/** How many people on this tab each of Filter's choices would leave. */
export function loadPeopleFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

export type PersonForAdmin = {
  person: SitePerson
  /** Every field the site has for people. The panel shows those of the person's roles. */
  sections: CustomSection[]
  /** The neighbourhoods somebody can serve. Empty while the site has none picked. */
  neighbourhoods: PersonArea[]
  gaps: PersonGap[]
  takeDowns: TakeDownRequest[]
  featured: PersonFeaturedState
  /** Who looks after the page, once an admin approved their claim. */
  owner: { claimId: string; email: string; since: Date } | null
}

const loadPersonFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }): Promise<PersonForAdmin | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [person, sections, neighbourhoods, takeDowns, featured, claim] = await Promise.all([
      findPerson(site, data.id),
      listCustomSections(site, undefined, "person"),
      siteNeighbourhoods(site),
      takeDownRequestsFor(site, data.id),
      personFeaturedState(site, data.id),
      approvedPersonClaim(site, data.id),
    ])
    const owner = claim && { claimId: claim.id, email: claim.accountEmail, since: claim.reviewedAt ?? claim.createdAt }
    return person ? { person, sections, neighbourhoods, gaps: gapsOf(person), takeDowns, featured, owner } : null
  })

/** One person for the panel on the right. */
export function loadPerson(id: string) {
  return loadPersonFn({ data: { id } })
}

/** A draft's page with the events and posts it will show once it is published. */
export type PersonPreview = PublicPersonPage & { events: PersonEvents | null; posts: PublicPostCard[] }

const previewFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId)
  .handler(async ({ data, context }): Promise<PersonPreview | null> => {
    const site = await siteById(await workspaceIdForRequest(context.user.id))
    const page = site && (await previewPerson(site, data.id))
    if (!page) return null
    // An admin is signed in, so a page kept for members counts as open.
    const [eventsOpen, postsOpen] = await Promise.all([
      eventsAccessFor(site.id, async () => true),
      postsAccessFor(site.id, async () => true),
    ])
    const [events, posts] = await Promise.all([
      eventsOpen ? eventsOfPerson(site.id, data.id, wallClockAt(page.timeZone, new Date())) : null,
      postsOpen ? postsAboutPerson(site.id, data.id) : [],
    ])
    return { ...page, events, posts }
  })

/** A draft as visitors would see it, for an admin alone. */
export function loadPersonPreview(id: string) {
  return previewFn({ data: { id } })
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      firstName: z.string().max(PERSON_NAME_MAX),
      lastName: z.string().max(PERSON_NAME_MAX),
      roleId: idInput.nullable().optional(),
      place: personPlaceInput.nullable().optional(),
    })
  )
  .handler(async ({ data, context }) =>
    createPerson(await workspaceIdForRequest(context.user.id), data, { userId: context.user.id })
  )

/** A new draft. Only a name is needed. */
export function saveNewPerson(input: NewPerson) {
  return createFn({ data: input })
}

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      id: idInput,
      patch: z
        .object({
          ...personDetailsShape,
          slug: z.string().max(160),
          privateEmail: z.string().max(PERSON_EMAIL_MAX),
          roleIds: z.array(idInput).max(PERSON_ROLES_MAX),
          places: personPlacesInput,
          areaIds: z.array(idInput).max(PERSON_AREAS_MAX),
        })
        .partial(),
    })
  )
  .handler(
    async ({ data, context }): Promise<SitePerson> =>
      updatePerson(await workspaceIdForRequest(context.user.id), data.id, data.patch)
  )

/** Saves only the fields that changed. */
export function savePerson(id: string, patch: PersonPatch) {
  return saveFn({ data: { id, patch } })
}

const publishFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ evenSo: z.boolean().optional() }))
  .handler(async ({ data, context }) =>
    publishPerson(await workspaceIdForRequest(context.user.id), data.id, { evenSo: data.evenSo })
  )

/** `evenSo` is the admin's yes, once told this person asked for their page to come down. */
export function publishDraftPerson(id: string, evenSo?: boolean) {
  return publishFn({ data: { id, evenSo } })
}

const leaveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ reason: z.enum(LEFT_REASONS) }))
  .handler(async ({ data, context }) =>
    takePersonOffLists(await workspaceIdForRequest(context.user.id), data.id, data.reason, context.user.id)
  )

export function takeOffLists(id: string, reason: LeftReason) {
  return leaveFn({ data: { id, reason } })
}

const backFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId)
  .handler(async ({ data, context }) => putPersonBack(await workspaceIdForRequest(context.user.id), data.id))

export function putBackOnLists(id: string) {
  return backFn({ data: { id } })
}

const takeDownFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId.extend({ takeDown: z.boolean() }))
  .handler(async ({ data, context }) =>
    answerTakeDown(await workspaceIdForRequest(context.user.id), data.id, {
      takeDown: data.takeDown,
      adminId: context.user.id,
    })
  )

/** Answers "This is me and I want it taken down". */
export function answerPersonTakeDown(id: string, takeDown: boolean) {
  return takeDownFn({ data: { id, takeDown } })
}

const duplicateFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(oneId)
  .handler(async ({ data, context }) =>
    duplicatePerson(await workspaceIdForRequest(context.user.id), data.id, { userId: context.user.id })
  )

export function copyPerson(id: string) {
  return duplicateFn({ data: { id } })
}

const changeFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      ids: bulkIdsInput,
      change: z.union([
        statusChangeInput,
        z.object({ kind: z.literal("role"), roleId: idInput }),
        z.object({ kind: z.literal("featured"), featured: z.boolean() }),
      ]),
    })
  )
  .handler(async ({ data, context }) =>
    changePeople(await workspaceIdForRequest(context.user.id), data.ids, data.change)
  )

export function changeManyPeople(ids: string[], change: PeopleBulkChange) {
  return changeFn({ data: { ids, change } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ ids: bulkIdsInput }))
  .handler(async ({ data, context }) => deletePeople(await workspaceIdForRequest(context.user.id), data.ids))

export function removePeople(ids: string[]) {
  return deleteFn({ data: { ids } })
}
