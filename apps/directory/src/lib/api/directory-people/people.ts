import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput, statusChangeInput } from "@/lib/api/bulk-change-input"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { LISTING_VIEW_RANGES, type ListingViewRange } from "@/lib/directory/listing-sort"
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
import { isWaitingNeed, peopleTabCounts, type PeopleTabCounts } from "@/server/directory-people/tab-counts"
import {
  answerTakeDown,
  changePeople,
  createPerson,
  deletePeople,
  duplicatePerson,
  findPerson,
  gapsOf,
  listPeople,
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
import { readPersonViews, type PersonViews } from "@/server/directory-people/views"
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
  PeopleTabCounts,
  PersonViews,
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
  tabCounts: PeopleTabCounts
}

const loadPeopleFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      tab: z.enum(PEOPLE_TABS),
      q: z.string().max(200).optional(),
      roleId: idInput.optional(),
      listingId: idInput.optional(),
      gap: z.enum(["any", ...PERSON_GAPS]).optional(),
      claimed: z.boolean().optional(),
      views: z.union([z.literal("all"), z.number().int()]).optional(),
      sort: z.enum(PEOPLE_SORT_COLUMNS).optional(),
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
    const reading = peopleNeedingYou(site)
    const [needs, tabCounts] = await Promise.all([reading, peopleTabCounts(site, undefined, reading)])
    const waiting = needs.filter(isWaitingNeed)
    if (data.tab === "needs" || data.tab === "waiting") {
      const words = data.q?.trim().toLowerCase()
      const list = (data.tab === "needs" ? needs : waiting).filter((need) => !words || need.name.toLowerCase().includes(words))
      return { people: [], needs: list.slice(offset, offset + pageSize), total: list.length, page, pageSize, tabCounts }
    }
    const views = LISTING_VIEW_RANGES.find((range) => range === data.views)
    const found = await listPeople(site, {
      tab: data.tab,
      search: data.q,
      roleId: data.roleId,
      listingId: data.listingId,
      gap: data.gap,
      claimed: data.claimed,
      views,
      sort: data.sort,
      direction: data.direction,
      limit: pageSize,
      offset,
    })
    return { ...found, needs: [], page, pageSize, tabCounts }
  })

export function loadPeoplePage(input: {
  tab: PeopleTab
  q?: string
  roleId?: string
  listingId?: string
  gap?: "any" | PersonGap
  claimed?: boolean
  views?: ListingViewRange
  sort?: PeopleSortColumn
  direction?: "asc" | "desc"
  page?: number
  limit?: number
}) {
  return loadPeopleFn({ data: input })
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

const viewsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(oneId.extend({ days: z.union([z.literal(7), z.literal(30), z.literal(365)]) }))
  .handler(async ({ data, context }): Promise<PersonViews> => {
    const site = await workspaceIdForRequest(context.user.id)
    const person = await findPerson(site, data.id)
    return person
      ? readPersonViews(site, person.slug, data.days)
      : { days: data.days, daily: [], total: 0, previousTotal: 0 }
  })

export function loadPersonViews(id: string, days: 7 | 30 | 365) {
  return viewsFn({ data: { id, days } })
}
