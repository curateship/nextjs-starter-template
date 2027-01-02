import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { CustomSection } from "@/lib/directory/custom-fields"
import { wallClockAt } from "@/lib/events/event-time"
import { ENQUIRY_STAGES, type EnquiryStage, type RealEstateEnquiry } from "@/lib/real-estate/enquiry-fields"
import { DEALS, type Deal, type RealEstateDetails } from "@/lib/real-estate/real-estate-fields"
import {
  realEstateDetailsSchema,
  realEstateUnitsSchema,
  type RealEstateUnitInput,
} from "@/lib/real-estate/real-estate-input"
import type { RealEstateKind } from "@/lib/real-estate/real-estate-kinds"
import type { PostingTerms } from "@/lib/real-estate/real-estate-settings"
import {
  realEstateTimesShape,
  type RealEstateTimes,
  type RealEstateTimesInput,
  type SavedRealEstateTimes,
  type RealEstateViewing,
} from "@/lib/real-estate/real-estate-times"
import { RENTAL_STAGES, type RentalApplication, type RentalStage } from "@/lib/real-estate/rental-application-fields"
import { appUrlFor } from "@/server/app-url"
import { listCustomSections } from "@/server/directory/custom-sections"
import { siteTimeZone } from "@/server/directory/settings"
import { userGet, userPost } from "@/server/guards"
import { siteForJobs } from "@/server/jobs/site"
import { enquiriesForProperty, setEnquiriesStage } from "@/server/real-estate/enquiries"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { siteNeighbourhoods, type RealEstateNeighbourhood } from "@/server/real-estate/neighbourhoods"
import {
  changeOwnerRealEstate,
  endOwnerRealEstate,
  hideOwnerSoldRealEstate,
  type OwnerProperties,
  ownerPropertiesFor,
  type OwnerProperty,
  ownerRealEstate,
  type OwnerRealEstateSend,
  ownerRealEstateSite,
  postOwnerRealEstateAgain,
  sendOwnerRealEstate,
  withdrawOwnerRealEstate,
} from "@/server/real-estate/owner-real-estate"
import { postingTermsFor, startPostingCheckout } from "@/server/real-estate/posting-fee"
import { tellAdminsAboutRealEstate } from "@/server/real-estate/real-estate-mail"
import {
  markNotGoingAhead,
  rentalApplicationsForProperty,
  setRentalApplicationsStage,
} from "@/server/real-estate/rental-applications"
import { readRealEstateTimes, saveRealEstateTimes } from "@/server/real-estate/times"
import { viewingsForProperty } from "@/server/real-estate/viewings"

import { getClaimErrorMessage } from "../directory/claims"

export type { OwnerProperties, OwnerProperty }

/**
 * An agent's doors for their own properties, on the business dashboard (task
 * real-estate/01, Parts 10 and 12). Every one needs a signed-in account, and
 * each checks on the server that the account looks after the listing, so an
 * id sent by hand for somebody else's gets nowhere. Refusals come back as
 * words for the agent rather than as failures.
 */
export const getOwnerRealEstateErrorMessage = getClaimErrorMessage

type Sent = { sent: true; terms: PostingTerms } | { sent: false; problem: string }

const idInput = z.string().min(1).max(36)
const sendInput = { details: realEstateDetailsSchema, units: realEstateUnitsSchema, consent: z.boolean() }

async function answer(result: OwnerRealEstateSend, deal: Deal): Promise<Sent> {
  if (result.outcome === "refused") return { sent: false, problem: result.problem }
  await tellAdminsAboutRealEstate(
    { id: result.id, workspaceId: result.workspaceId, title: result.title, deal, from: `the owner of ${result.listerName}` },
    result.kind
  )
  return { sent: true, terms: result.terms }
}

export type OwnerRealEstateForm = { details: RealEstateDetails; units: RealEstateUnitInput[]; consent: boolean }

const sendFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ claimId: idInput, ...sendInput }))
  .handler(async ({ data, context }) =>
    answer(await sendOwnerRealEstate(context.user.id, data.claimId, data), data.details.deal)
  )

/** A new property at the agent's listing, onto the admin's Waiting tab. */
export function sendPropertyForMyListing(claimId: string, form: OwnerRealEstateForm) {
  return sendFn({ data: { claimId, ...form } })
}

const changeFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: idInput, ...sendInput }))
  .handler(async ({ data, context }) =>
    answer(await changeOwnerRealEstate(context.user.id, data.propertyId, data), data.details.deal)
  )

/** New details for one of the agent's properties: a change to a live one, or a fix to one that is not up. */
export function sendChangeToMyProperty(propertyId: string, form: OwnerRealEstateForm) {
  return changeFn({ data: { propertyId, ...form } })
}

const endFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: idInput, how: z.enum(["done", "down"]), showAsEnded: z.boolean() }))
  .handler(async ({ data, context }) => endOwnerRealEstate(context.user.id, data.propertyId, data))

/** Mark as sold, Mark as rented or Take it down: the property ends at once, with no review. */
export function endMyProperty(propertyId: string, how: "done" | "down", showAsEnded: boolean) {
  return endFn({ data: { propertyId, how, showAsEnded } })
}

const propertyInput = z.object({ propertyId: idInput })

const hideSoldFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }) => hideOwnerSoldRealEstate(context.user.id, data.propertyId))

/** Stop showing it as sold, or as rented: it leaves the Recently sold page at once. */
export function stopShowingMySoldProperty(propertyId: string) {
  return hideSoldFn({ data: { propertyId } })
}

const withdrawFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }) => withdrawOwnerRealEstate(context.user.id, data.propertyId))

/** "Withdraw": a property, or a change to an active one, taken back while it still waits for the admin. */
export function withdrawMyProperty(propertyId: string) {
  return withdrawFn({ data: { propertyId } })
}

const againFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }): Promise<Sent> => {
    const mine = await ownerRealEstate(context.user.id, data.propertyId)
    if (!mine) return { sent: false, problem: "That property is not one of yours." }
    const today = wallClockAt(await siteTimeZone(mine.workspaceId), new Date()).slice(0, 10)
    return answer(await postOwnerRealEstateAgain(context.user.id, data.propertyId, today), mine.deal)
  })

/** "Post again": a new property with an ended one's details, onto the Waiting tab. */
export function postMyPropertyAgain(propertyId: string) {
  return againFn({ data: { propertyId } })
}

const payFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }): Promise<{ url: string } | { problem: string }> => {
    const mine = await ownerRealEstate(context.user.id, data.propertyId)
    if (!mine) return { problem: "That property is not one of yours." }
    const site = await siteForJobs(mine.workspaceId)
    const checkout = await startPostingCheckout(site, mine.id, "post", {
      email: context.user.email,
      cancelUrl: appUrlFor("/my/business/properties"),
    })
    if (checkout.outcome === "refused") return { problem: checkout.problem }
    return { url: checkout.outcome === "pay" ? checkout.url : `${site.url}/real-estate/${mine.slug}` }
  })

/** Where the agent pays for a property that was approved. */
export function payForMyProperty(propertyId: string) {
  return payFn({ data: { propertyId } })
}

const loadFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<OwnerProperties> => ownerPropertiesFor(context.user.id))

/** The properties this account posted, by listing, and which listings may post. */
export function loadMyListingProperties() {
  return loadFn()
}

/** What the agent's window needs from the site: its kinds, its own fields, and what the next property costs. */
export type OwnerRealEstateFormData = {
  kinds: RealEstateKind[]
  neighbourhoods: RealEstateNeighbourhood[]
  sections: CustomSection[]
  /** What the next property costs, for sale and for rent, said before it is sent. */
  terms: Record<Deal, PostingTerms>
  /** Where enquiries go until the agent types another address. */
  email: string
}

const loadFormFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(z.object({ claimId: idInput, propertyId: idInput.optional() }))
  .handler(async ({ data, context }): Promise<OwnerRealEstateFormData | null> => {
    const site = await ownerRealEstateSite(context.user.id, { claimId: data.claimId })
    if (!site) return null
    const who = { listingId: site.listingId, exceptId: data.propertyId }
    const [kinds, neighbourhoods, sections, ...terms] = await Promise.all([
      listRealEstateKinds(site.workspaceId),
      siteNeighbourhoods(site.workspaceId),
      listCustomSections(site.workspaceId, undefined, "property"),
      ...DEALS.map((deal) => postingTermsFor(site.workspaceId, who, deal)),
    ])
    return {
      kinds: kinds.map((kind) => ({ ...kind, propertyCount: 0 })),
      neighbourhoods,
      sections,
      terms: { sale: terms[0]!, rent: terms[1]! },
      email: context.user.email,
    }
  })

export function loadMyPropertyForm(claimId: string, propertyId?: string) {
  return loadFormFn({ data: { claimId, propertyId } })
}

// ---------------------------------------------------------------------------
// Who asked, booked and applied, and the property's times (Parts 32 to 37)
// ---------------------------------------------------------------------------

const NOT_YOURS = "That property is not one of yours."

/** Everybody who asked about, booked a viewing of, or applied to rent one of the agent's properties. */
export type MyPropertyPeople = {
  property: { id: string; title: string; deal: Deal }
  enquiries: RealEstateEnquiry[]
  viewings: RealEstateViewing[]
  applications: RentalApplication[]
}

const peopleFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }): Promise<MyPropertyPeople | null> => {
    // Theirs, and only while they still look after its listing.
    const mine = await ownerRealEstate(context.user.id, data.propertyId)
    if (!mine) return null
    const [enquiries, viewings, applications] = await Promise.all([
      enquiriesForProperty(mine.workspaceId, mine.id),
      viewingsForProperty(mine.workspaceId, mine.id),
      rentalApplicationsForProperty(mine.workspaceId, mine.id),
    ])
    return { property: { id: mine.id, title: mine.title, deal: mine.deal }, enquiries, viewings, applications }
  })

/** The people behind one of the agent's properties, or null when it is not theirs. */
export function loadMyPropertyPeople(propertyId: string) {
  return peopleFn({ data: { propertyId } })
}

const enquiryStageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: idInput, enquiryId: idInput, stage: z.enum(ENQUIRY_STAGES) }))
  .handler(async ({ data, context }) => {
    const site = await ownerRealEstateSite(context.user.id, { propertyId: data.propertyId })
    if (!site) throw new Error(NOT_YOURS)
    await setEnquiriesStage(site.workspaceId, [data.enquiryId], data.stage, undefined, data.propertyId)
  })

/** Moves one enquiry about the agent's own property to a stage. */
export function saveMyEnquiryStage(input: { propertyId: string; enquiryId: string; stage: EnquiryStage }) {
  return enquiryStageFn({ data: input })
}

const rentalStageFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(
    z.object({ propertyId: idInput, applicationId: idInput, stage: z.enum(RENTAL_STAGES), emailThem: z.boolean() })
  )
  .handler(async ({ data, context }): Promise<{ emailed: boolean }> => {
    const found = await ownerRealEstateSite(context.user.id, { propertyId: data.propertyId })
    if (!found) throw new Error(NOT_YOURS)
    if (data.stage === "not_going_ahead") {
      return markNotGoingAhead(await siteForJobs(found.workspaceId), data.applicationId, data.emailThem, {
        propertyId: data.propertyId,
      })
    }
    await setRentalApplicationsStage(found.workspaceId, [data.applicationId], data.stage, undefined, data.propertyId)
    return { emailed: false }
  })

/** Moves one applicant for the agent's own rental to a stage. `emailThem` counts only for Not going ahead. */
export function saveMyRentalApplicationStage(input: {
  propertyId: string
  applicationId: string
  stage: RentalStage
  emailThem: boolean
}) {
  return rentalStageFn({ data: input })
}

const timesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .inputValidator(propertyInput)
  .handler(async ({ data, context }): Promise<RealEstateTimes | null> => {
    const site = await ownerRealEstateSite(context.user.id, { propertyId: data.propertyId })
    return site ? readRealEstateTimes(site.workspaceId, data.propertyId) : null
  })

/** The open houses and viewing times of one of the agent's properties, or null when it is not theirs. */
export function loadMyPropertyTimes(propertyId: string) {
  return timesFn({ data: { propertyId } })
}

const saveTimesFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ propertyId: idInput, ...realEstateTimesShape }))
  .handler(async ({ data, context }): Promise<SavedRealEstateTimes> => {
    const found = await ownerRealEstateSite(context.user.id, { propertyId: data.propertyId })
    if (!found) throw new Error(NOT_YOURS)
    return saveRealEstateTimes(await siteForJobs(found.workspaceId), data.propertyId, data)
  })

/** Saves the times of one of the agent's own properties. They go up with no review. */
export function saveMyPropertyTimes(propertyId: string, times: RealEstateTimesInput) {
  return saveTimesFn({ data: { propertyId, ...times } })
}
