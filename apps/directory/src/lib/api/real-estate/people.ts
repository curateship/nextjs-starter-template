import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { bulkIdsInput } from "@/lib/api/bulk-change-input"
import { type VisitorSort, visitorSortInput } from "@/lib/directory/visitor-sort"
import { ENQUIRY_STAGES, type EnquiryStage, type RealEstateEnquiry } from "@/lib/real-estate/enquiry-fields"
import {
  realEstateTimesShape,
  type RealEstateTimes,
  type RealEstateTimesInput,
  type SavedRealEstateTimes,
  type RealEstateViewing,
} from "@/lib/real-estate/real-estate-times"
import { RENTAL_STAGES, type RentalApplication, type RentalStage } from "@/lib/real-estate/rental-application-fields"
import { adminGet, adminPost } from "@/server/guards"
import { siteForJobs } from "@/server/jobs/site"
import { deleteEnquiries, listEnquiries, setEnquiriesStage } from "@/server/real-estate/enquiries"
import { findRealEstate } from "@/server/real-estate/real-estate"
import {
  deleteRentalApplications,
  listRentalApplications,
  markNotGoingAhead,
  setRentalApplicationsStage,
} from "@/server/real-estate/rental-applications"
import { readRealEstateTimes, saveRealEstateTimes } from "@/server/real-estate/times"
import { listViewings } from "@/server/real-estate/viewings"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { RealEstateEnquiry, RealEstateViewing, RentalApplication }

/**
 * The Real estate dashboard's doors for the people who asked, booked and
 * applied, and for a property's open houses and viewing times (task
 * real-estate/01, Parts 32 to 37). All admin-only, and all work on the site
 * the admin has open, read on the server rather than sent by the page.
 */

const idInput = z.string().min(1).max(36)
const idsInput = z.object({ ids: bulkIdsInput })
const paging = {
  propertyId: idInput.optional(),
  q: z.string().max(200).optional(),
  page: z.number().int().min(1).max(10_000).optional(),
  limit: z.number().int().min(1).max(200).optional(),
  ...visitorSortInput,
}
type Paging = { propertyId?: string; q?: string; page?: number; limit?: number } & VisitorSort

/** One page of a row, and the property the list is narrowed to, by name, for its Filter. */
type PageOf<Row> = Row & { total: number; page: number; pageSize: number; property: { id: string; title: string } | null }

async function narrowedTo(site: string, propertyId: string | undefined) {
  const property = propertyId ? await findRealEstate(site, propertyId) : null
  return property ? { id: property.id, title: property.title } : null
}

export type EnquiriesPage = PageOf<{ enquiries: RealEstateEnquiry[] }>

const loadEnquiriesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ stage: z.enum(ENQUIRY_STAGES).optional(), ...paging }))
  .handler(async ({ data, context }): Promise<EnquiriesPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const [found, property] = await Promise.all([
      listEnquiries(site, {
        stage: data.stage,
        propertyId: data.propertyId,
        search: data.q,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sort: data.sort,
        direction: data.direction,
      }),
      narrowedTo(site, data.propertyId),
    ])
    return { ...found, page, pageSize, property }
  })

export function loadEnquiriesPage(input: Paging & { stage?: EnquiryStage }) {
  return loadEnquiriesFn({ data: input })
}

const enquiryStageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput.extend({ stage: z.enum(ENQUIRY_STAGES) }))
  .handler(async ({ data, context }) =>
    setEnquiriesStage(await workspaceIdForRequest(context.user.id), data.ids, data.stage)
  )

/** Moves enquiries to a stage. Nobody is emailed. */
export function saveEnquiriesStage(ids: string[], stage: EnquiryStage) {
  return enquiryStageFn({ data: { ids, stage } })
}

const deleteEnquiriesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => deleteEnquiries(await workspaceIdForRequest(context.user.id), data.ids))

export function removeEnquiries(ids: string[]) {
  return deleteEnquiriesFn({ data: { ids } })
}

export type ViewingsPage = PageOf<{ viewings: RealEstateViewing[] }>

const loadViewingsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ passed: z.boolean().optional(), ...paging }))
  .handler(async ({ data, context }): Promise<ViewingsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const [found, property] = await Promise.all([
      listViewings(site, {
        passed: data.passed,
        propertyId: data.propertyId,
        search: data.q,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sort: data.sort,
        direction: data.direction,
      }),
      narrowedTo(site, data.propertyId),
    ])
    return { ...found, page, pageSize, property }
  })

/** The bookings still to come, soonest first, or the ones whose time has passed. */
export function loadViewingsPage(input: Paging & { passed?: boolean }) {
  return loadViewingsFn({ data: input })
}

export type RentalApplicationsPage = PageOf<{ applications: RentalApplication[] }>

const loadApplicationsFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ stage: z.enum(RENTAL_STAGES).optional(), ...paging }))
  .handler(async ({ data, context }): Promise<RentalApplicationsPage> => {
    const pageSize = data.limit ?? 50
    const page = data.page ?? 1
    const site = await workspaceIdForRequest(context.user.id)
    const [found, property] = await Promise.all([
      listRentalApplications(site, {
        stage: data.stage,
        propertyId: data.propertyId,
        search: data.q,
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sort: data.sort,
        direction: data.direction,
      }),
      narrowedTo(site, data.propertyId),
    ])
    return { ...found, page, pageSize, property }
  })

export function loadRentalApplicationsPage(input: Paging & { stage?: RentalStage }) {
  return loadApplicationsFn({ data: input })
}

const rentalStageFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput.extend({ stage: z.enum(RENTAL_STAGES) }))
  .handler(async ({ data, context }) =>
    setRentalApplicationsStage(await workspaceIdForRequest(context.user.id), data.ids, data.stage)
  )

/** Moves applicants to a stage. Nobody is emailed. */
export function saveRentalApplicationsStage(ids: string[], stage: RentalStage) {
  return rentalStageFn({ data: { ids, stage } })
}

const notGoingAheadFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id: idInput, emailThem: z.boolean() }))
  .handler(async ({ data, context }) =>
    markNotGoingAhead(await siteForJobs(await workspaceIdForRequest(context.user.id)), data.id, data.emailThem)
  )

/** Marks one applicant Not going ahead, and emails them when the box was ticked. */
export function saveNotGoingAhead(input: { id: string; emailThem: boolean }) {
  return notGoingAheadFn({ data: input })
}

const deleteApplicationsFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(idsInput)
  .handler(async ({ data, context }) => deleteRentalApplications(await workspaceIdForRequest(context.user.id), data.ids))

export function removeRentalApplications(ids: string[]) {
  return deleteApplicationsFn({ data: { ids } })
}

// ---------------------------------------------------------------------------
// Open houses and viewing times
// ---------------------------------------------------------------------------

const loadTimesFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ propertyId: idInput }))
  .handler(async ({ data, context }): Promise<RealEstateTimes> =>
    readRealEstateTimes(await workspaceIdForRequest(context.user.id), data.propertyId)
  )

/** A property's open houses and viewing times still to come. */
export function loadRealEstateTimes(propertyId: string) {
  return loadTimesFn({ data: { propertyId } })
}

const saveTimesFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ propertyId: idInput, ...realEstateTimesShape }))
  .handler(async ({ data, context }): Promise<SavedRealEstateTimes> => {
    const site = await siteForJobs(await workspaceIdForRequest(context.user.id))
    return saveRealEstateTimes(site, data.propertyId, data)
  })

/** Saves a property's times. Everybody who booked a viewing that moved or went is emailed. */
export function saveRealEstateTimesFor(propertyId: string, times: RealEstateTimesInput) {
  return saveTimesFn({ data: { propertyId, ...times } })
}
