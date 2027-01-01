import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { ALL_TAB, filledInput, oneTab, type OrAll } from "@/lib/directory/all-tab"
import type { CustomSection } from "@/lib/directory/custom-fields"
import { type ListingViewRange, viewRangeInput } from "@/lib/directory/listing-sort"
import { isValidDateString } from "@/lib/events/calendar-grid"
import type { PropertyFeaturedState } from "@/lib/real-estate/real-estate-featured"
import {
  DEALS,
  REAL_ESTATE_LISTER_NAME_MAX,
  REAL_ESTATE_REVIEW_NOTE_MAX,
  REAL_ESTATE_TITLE_MAX,
  type Deal,
  type RealEstateCounts,
} from "@/lib/real-estate/real-estate-fields"
import {
  realEstateDetailsShape,
  realEstateUnitsSchema,
  type RealEstateUnitInput,
} from "@/lib/real-estate/real-estate-input"
import {
  REAL_ESTATE_SORT_COLUMNS,
  REAL_ESTATE_TABS,
  type RealEstateSortColumn,
  type RealEstateTab,
} from "@/lib/real-estate/real-estate-sort"
import { listCustomSections } from "@/server/directory/custom-sections"
import { adminGet, adminPost } from "@/server/guards"
import { siteForJobs } from "@/server/jobs/site"
import { decideRealEstate, deleteRealEstateForAdmin } from "@/server/real-estate/decisions"
import { propertiesWithPaidSpot, propertyFeaturedState } from "@/server/real-estate/featured-properties"
import { realEstateCountsFor } from "@/server/real-estate/property-counts"
import { mailRealEstatePrivateLink } from "@/server/real-estate/real-estate-mail"
import { renewManageLink } from "@/server/real-estate/submissions"
import {
  changesDroppedByEnding,
  copyRealEstate,
  createRealEstate,
  endRealEstate,
  getRealEstateRecord,
  listRealEstate,
  matchingRealEstateIds,
  realEstateFilterCounts,
  reportedProperties,
  type ReportedProperty,
  markRealEstateEnded,
  publishRealEstate,
  type RealEstateDecision,
  realEstateDeleteImpact,
  type RealEstatePatch,
  type RealEstateRecord,
  realEstateTabCounts,
  setRealEstateKind,
  type SiteRealEstate,
  stopShowingAsEnded,
  updateRealEstate,
} from "@/server/real-estate/real-estate"
import { readRealEstateTimes } from "@/server/real-estate/times"
import { saveRealEstateUnits } from "@/server/real-estate/units"
import { siteNeighbourhoods, type RealEstateNeighbourhood } from "@/server/real-estate/neighbourhoods"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

import { getListingErrorMessage } from "../directory/listings"

export type { RealEstateDecision, RealEstatePatch, RealEstateRecord, ReportedProperty, SiteRealEstate }

/**
 * The Real estate dashboard's doors for properties. All admin-only, and all
 * work on the site the admin has open, read on the server rather than sent by
 * the page. The server's refusals are sentences, so they pass through.
 */
export const getRealEstateErrorMessage = getListingErrorMessage

const idInput = z.string().min(1).max(36)

export type RealEstateListPage = {
  properties: SiteRealEstate[]
  /** Needs you: the open reports that cannot wait, above the first page of what else waits. */
  reports: ReportedProperty[]
  /** How often each one's page was opened, and how many asked, booked and applied, by property id. */
  counts: Record<string, RealEstateCounts>
  total: number
  page: number
  pageSize: number
  tabCounts: Record<RealEstateTab, number>
}

export type RealEstateListInput = {
  tab: OrAll<RealEstateTab>
  kindId?: string
  filled?: string
  deal?: Deal
  sort?: RealEstateSortColumn
  direction?: "asc" | "desc"
  /** The days Views are counted over. */
  days?: ListingViewRange
  q?: string
  page?: number
  limit?: number
}

const loadListFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(
    z.object({
      tab: z.enum([...REAL_ESTATE_TABS, ALL_TAB]),
      filled: filledInput,
      kindId: idInput.optional(),
      deal: z.enum(DEALS).optional(),
      sort: z.enum(REAL_ESTATE_SORT_COLUMNS).optional(),
      direction: z.enum(["asc", "desc"]).optional(),
      days: viewRangeInput,
      q: z.string().max(200).optional(),
      page: z.number().int().min(1).max(10_000).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    })
  )
  .handler(async ({ data, context }): Promise<RealEstateListPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const narrowed = { search: data.q, kindId: data.kindId, deal: data.deal, filled: data.filled }
    const [found, reports, tabCounts] = await Promise.all([
      listRealEstate(site, {
        ...narrowed,
        tab: oneTab(data.tab),
        viewDays: data.days,
        sort: data.sort,
        direction: data.direction,
        limit: pageSize,
        offset: (page - 1) * pageSize,
      }),
      data.tab === "waiting" && page === 1 ? reportedProperties(site, narrowed) : [],
      realEstateTabCounts(site, narrowed),
    ])
    const counts = await realEstateCountsFor(site, found.properties, undefined, data.days)
    return { ...found, reports, counts, page, pageSize, tabCounts }
  })

/** One page of one tab of the Properties list, with every tab's count. */
export function loadRealEstateList(input: RealEstateListInput) {
  return loadListFn({ data: input })
}

const matchingInput = z.object({
  tab: z.enum([...REAL_ESTATE_TABS, ALL_TAB]),
  filled: filledInput,
  kindId: idInput.optional(),
  deal: z.enum(DEALS).optional(),
  q: z.string().max(200).optional(),
})
type MatchingInput = z.input<typeof matchingInput>

const matchingFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) =>
    matchingRealEstateIds(await workspaceIdForRequest(context.user.id), { ...data, tab: oneTab(tab), search: q })
  )

/** Every property these find, over all the pages. */
export function loadMatchingRealEstate(input: MatchingInput) {
  return matchingFn({ data: input })
}

const filterCountsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(matchingInput)
  .handler(async ({ data: { q, tab, ...data }, context }) =>
    realEstateFilterCounts(await workspaceIdForRequest(context.user.id), { ...data, tab: oneTab(tab), search: q })
  )

/** How many properties on this tab each of Filter's choices would leave. */
export function loadRealEstateFilterCounts(input: MatchingInput) {
  return filterCountsFn({ data: input })
}

export type RealEstateForAdmin = RealEstateRecord & {
  /** The site's own property fields. */
  sections: CustomSection[]
  /** The site's neighbourhoods, for the Neighbourhood line. */
  neighbourhoods: RealEstateNeighbourhood[]
  /** Its page's views, and how many asked, booked and applied. Null for a poster's change, which has no page. */
  counts: RealEstateCounts | null
  /** How many open houses and viewing times it has to come. */
  timesToCome: { openHouses: number; viewingTimes: number }
  /** The admin's Featured switch, and a paid spot running on it (Part 42). */
  featured: PropertyFeaturedState
}

const loadOneFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<RealEstateForAdmin | null> => {
    const site = await workspaceIdForRequest(context.user.id)
    const [record, sections, neighbourhoods] = await Promise.all([
      getRealEstateRecord(site, data.id),
      listCustomSections(site, undefined, "property"),
      siteNeighbourhoods(site),
    ])
    if (!record) return null
    const { property } = record
    const [counts, times, featured] = await Promise.all([
      property.changesPropertyId ? null : realEstateCountsFor(site, [property]),
      readRealEstateTimes(site, property.id),
      propertyFeaturedState(site, property.id),
    ])
    return {
      ...record,
      sections,
      neighbourhoods,
      counts: counts?.[property.id] ?? null,
      timesToCome: { openHouses: times.openHouses.length, viewingTimes: times.viewingTimes.length },
      featured,
    }
  })

const loadNeighbourhoodsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .handler(async ({ context }): Promise<RealEstateNeighbourhood[]> => siteNeighbourhoods(await workspaceIdForRequest(context.user.id)))

/** The site's neighbourhoods, for the home page's Properties row. */
export function loadRealEstateNeighbourhoods() {
  return loadNeighbourhoodsFn()
}

/** One property, or a poster's change to one, for the panel on the right. */
export function loadRealEstate(id: string) {
  return loadOneFn({ data: { id } })
}

const createFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({
      title: z.string().max(REAL_ESTATE_TITLE_MAX),
      deal: z.enum(DEALS),
      listingId: idInput.nullable(),
      listerName: z.string().max(REAL_ESTATE_LISTER_NAME_MAX).optional(),
      kindId: idInput.nullable().optional(),
    })
  )
  .handler(async ({ data, context }) =>
    createRealEstate(await workspaceIdForRequest(context.user.id), data, {
      userId: context.user.id,
      email: context.user.email,
    })
  )

/** A new draft: a title, for sale or for rent, and who listed it. */
export function saveNewRealEstate(input: { title: string; deal: Deal; listingId: string | null; listerName?: string; kindId?: string | null }) {
  return createFn({ data: input })
}

const patchInput = z
  .object({
    ...realEstateDetailsShape,
    slug: z.string().max(160),
    listingId: idInput.nullable(),
    listerName: z.string().max(REAL_ESTATE_LISTER_NAME_MAX),
    endsOn: z.string().refine(isValidDateString, "Pick a day from the calendar."),
  })
  .partial()

const saveFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, patch: patchInput }))
  .handler(
    async ({ data, context }): Promise<SiteRealEstate> =>
      updateRealEstate(await workspaceIdForRequest(context.user.id), data.id, data.patch)
  )

/** Saves only the fields that changed. */
export function saveRealEstate(id: string, patch: RealEstatePatch) {
  return saveFn({ data: { id, patch } })
}

const saveUnitsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, units: realEstateUnitsSchema }))
  .handler(
    async ({ data, context }): Promise<SiteRealEstate> =>
      saveRealEstateUnits(await workspaceIdForRequest(context.user.id), data.id, data.units)
  )

/** Saves a building's whole list of units, in the order given. */
export function saveRealEstateUnitList(id: string, units: RealEstateUnitInput[]) {
  return saveUnitsFn({ data: { id, units } })
}

const publishFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }) =>
    publishRealEstate(await workspaceIdForRequest(context.user.id), data.id, context.user.id)
  )

/** Puts a draft up for its days: 90 for a sale, 30 for a rental. */
export function publishDraftRealEstate(id: string) {
  return publishFn({ data: { id } })
}

const decideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ id: idInput, approve: z.boolean(), note: z.string().max(REAL_ESTATE_REVIEW_NOTE_MAX).optional() })
  )
  .handler(async ({ data, context }): Promise<RealEstateDecision & { emailed: boolean }> => {
    const site = await siteForJobs(await workspaceIdForRequest(context.user.id))
    return decideRealEstate(site, data.id, { approve: data.approve, note: data.note, adminId: context.user.id })
  })

/** Approves or turns down a property or a change, and emails whoever sent it. */
export function answerRealEstate(input: { id: string; approve: boolean; note?: string }) {
  return decideFn({ data: input })
}

const newLinkFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }): Promise<{ emailed: boolean }> => {
    const site = await siteForJobs(await workspaceIdForRequest(context.user.id))
    const link = await renewManageLink(site, data.id)
    if (!link) throw new Error("This property has no private link. Only one sent through Post a property has.")
    const emailed = await mailRealEstatePrivateLink({
      site,
      property: { workspaceId: site.id, title: link.title, deal: link.deal },
      to: link.to,
      privateUrl: link.url,
    })
    return { emailed }
  })

/** Emails a poster with no account a new private link. The old one stops working at once. */
export function sendNewPrivateLink(id: string) {
  return newLinkFn({ data: { id } })
}

const copyFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, again: z.boolean().optional() }))
  .handler(async ({ data, context }) =>
    copyRealEstate(
      await workspaceIdForRequest(context.user.id),
      data.id,
      { userId: context.user.id },
      { again: data.again }
    )
  )

/** Duplicate: a new draft with "(copy)" after its title. */
export function duplicateRealEstate(id: string) {
  return copyFn({ data: { id } })
}

/** Post again: a new draft with an ended property's details and its own title. */
export function postRealEstateAgain(id: string) {
  return copyFn({ data: { id, again: true } })
}

const idsInput = z.object({ ids: bulkIdsInput })

const impactFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => {
    const site = await workspaceIdForRequest(context.user.id)
    const [impact, paidSpots] = await Promise.all([
      realEstateDeleteImpact(site, data.ids),
      propertiesWithPaidSpot(site, data.ids),
    ])
    return { ...impact, paidSpots }
  })

/** What deleting these properties takes with it, read before anything goes. */
export function loadRealEstateDeleteImpact(ids: string[]) {
  return impactFn({ data: { ids } })
}

const droppedChangesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => changesDroppedByEnding(await workspaceIdForRequest(context.user.id), data.ids))

/** How many waiting changes ending these properties drops, read before it is asked. */
export function loadChangesDroppedByEnding(ids: string[]) {
  return droppedChangesFn({ data: { ids } })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) =>
    deleteRealEstateForAdmin(await workspaceIdForRequest(context.user.id), data.ids)
  )

export function removeRealEstate(ids: string[]) {
  return deleteFn({ data: { ids } })
}

const endFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => endRealEstate(await workspaceIdForRequest(context.user.id), data.ids))

/** End, on Select's action bar: every active one in the selection is taken down. */
export function endRealEstateNow(ids: string[]) {
  return endFn({ data: { ids } })
}

const markEndedFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, how: z.enum(["done", "down"]), showAsEnded: z.boolean().optional() }))
  .handler(async ({ data, context }) =>
    markRealEstateEnded(await workspaceIdForRequest(context.user.id), data.id, {
      how: data.how,
      showAsEnded: data.showAsEnded,
      by: "admin",
    })
  )

const stopShowingFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput }))
  .handler(async ({ data, context }) => stopShowingAsEnded(await workspaceIdForRequest(context.user.id), data.id))

/** `Stop showing as Sold`: it leaves the Recently sold page, and its page says "No longer available". */
export function stopShowingRealEstateAsEnded(id: string) {
  return stopShowingFn({ data: { id } })
}

/** `Mark as sold` or `Mark as rented`, with the tick "Show it as Sold on the site". */
export function markRealEstateDone(id: string, showAsEnded: boolean) {
  return markEndedFn({ data: { id, how: "done", showAsEnded } })
}

/** `Take it down`. */
export function takeRealEstateDown(id: string) {
  return markEndedFn({ data: { id, how: "down" } })
}

const setKindFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput.extend({ kindId: idInput.nullable() }))
  .handler(async ({ data, context }) =>
    setRealEstateKind(await workspaceIdForRequest(context.user.id), data.ids, data.kindId)
  )

export function saveRealEstateKind(ids: string[], kindId: string | null) {
  return setKindFn({ data: { ids, kindId } })
}
