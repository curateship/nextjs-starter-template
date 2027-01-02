import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  ENQUIRIES_CLOSED,
  ENQUIRY_EMAIL_MAX,
  ENQUIRY_MESSAGE_MAX,
  ENQUIRY_NAME_MAX,
  type EnquiryInput,
  type MyEnquiry,
} from "@/lib/real-estate/enquiry-fields"
import { VIEWING_CLOSED, type ViewingBookingInput } from "@/lib/real-estate/real-estate-times"
import {
  RENTAL_APPLY_CLOSED,
  RENTAL_APPLY_TRAP,
  RENTAL_FILES_MOST,
  RENTAL_INCOME_MAX,
  RENTAL_PHONE_MAX,
  RENTAL_TEXT_MAX,
  type RentalApplicationInput,
  type RentalApplyResult,
} from "@/lib/real-estate/rental-application-fields"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { findCurrentUser } from "@/server/auth/security"
import { enforceHumanCheck } from "@/server/auth/turnstile"
import { visitorSite } from "@/server/directory/public"
import { userGet } from "@/server/guards"
import { dashboardSiteId } from "@/server/my-dashboard/who"
import { myEnquiries, sendRealEstateEnquiry, type EnquiryResult } from "@/server/real-estate/enquiries"
import { siteShowingRealEstate } from "@/server/real-estate/posting-site"
import { applyToRent } from "@/server/real-estate/rental-applications"
import {
  bookViewing,
  cancelViewingBooking,
  readViewingCancelLink,
  type BookViewingResult,
  type ViewingCancelLink,
} from "@/server/real-estate/viewings"

export type { BookViewingResult, EnquiryResult, ViewingCancelLink }

/**
 * The forms on a property's page (task real-estate/01, Parts 32, 33, 36 and
 * 37): Ask about this property, Book a viewing and Apply to rent, with the
 * link that cancels a viewing and My enquiries. All but My enquiries work
 * with no account, and each of those is written down in
 * `src/app/open-endpoints.ts` with its reason.
 *
 * Every write is guarded by hand, because there is no guard for "anybody,
 * but only from our own pages": the origin check every `adminPost` runs, the
 * check that a person sent it, and the hourly limits on the server.
 */

const idInput = z.string().min(1).max(36)
const humanCheck = z.string().max(4096).optional()

const visitor = async () => ({ ip: requestIp(), userId: (await findCurrentUser().catch(() => null))?.id ?? null })

const sendEnquiryFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      propertyId: idInput,
      name: z.string().max(ENQUIRY_NAME_MAX),
      email: z.string().max(ENQUIRY_EMAIL_MAX),
      message: z.string().max(ENQUIRY_MESSAGE_MAX),
      wantsViewing: z.boolean(),
      unitName: z.string().max(60).optional(),
      humanCheckToken: humanCheck,
    })
  )
  .handler(async ({ data }): Promise<EnquiryResult> => {
    requireAppOrigin()
    await enforceHumanCheck(data.humanCheckToken)
    const site = await siteShowingRealEstate()
    if (!site) return { sent: false, problem: ENQUIRIES_CLOSED }
    const { propertyId, humanCheckToken: _token, ...input } = data
    return sendRealEstateEnquiry(site, propertyId, input, await visitor())
  })

/** Sends one enquiry to whoever posted the property. */
export function sendEnquiry(input: EnquiryInput & { propertyId: string; humanCheckToken?: string }) {
  return sendEnquiryFn({ data: input })
}

const bookViewingFn = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      timeId: idInput,
      name: z.string().max(ENQUIRY_NAME_MAX),
      email: z.string().max(ENQUIRY_EMAIL_MAX),
      humanCheckToken: humanCheck,
    })
  )
  .handler(async ({ data }): Promise<BookViewingResult> => {
    requireAppOrigin()
    await enforceHumanCheck(data.humanCheckToken)
    const site = await siteShowingRealEstate()
    if (!site) return { booked: false, problem: VIEWING_CLOSED }
    return bookViewing(site, data.timeId, { name: data.name, email: data.email }, await visitor())
  })

/** Books one viewing time. Both sides are emailed, and the visitor's email has the link that cancels it. */
export function bookViewingTime(input: ViewingBookingInput & { timeId: string; humanCheckToken?: string }) {
  return bookViewingFn({ data: input })
}

const cancelLinkInput = z.object({ b: idInput, t: z.string().min(1).max(64) })

const readViewingCancelFn = createServerFn({ method: "GET" })
  .inputValidator(cancelLinkInput)
  .handler(async ({ data }): Promise<ViewingCancelLink> => {
    // The link is the key, so it works whether or not the Real estate page is still open to visitors.
    const site = await visitorSite()
    return site ? readViewingCancelLink(site.id, data.b, data.t) : { state: "gone" }
  })

/** What a cancel link's page says. Reading it changes nothing: an email scanner opens links too. */
export function loadViewingCancelLink(input: { b: string; t: string }) {
  return readViewingCancelFn({ data: input })
}

const cancelViewingFn = createServerFn({ method: "POST" })
  .inputValidator(cancelLinkInput)
  .handler(async ({ data }): Promise<ViewingCancelLink> => {
    requireAppOrigin()
    const site = await visitorSite()
    return site ? cancelViewingBooking(site, data.b, data.t) : { state: "gone" }
  })

/** Cancels the booking a link is for, when its one button is clicked. */
export function cancelViewing(input: { b: string; t: string }) {
  return cancelViewingFn({ data: input })
}

const text = (value: FormDataEntryValue | null, max: number) => (typeof value === "string" ? value.slice(0, max) : "")

const APPLY_BOXES = {
  name: ENQUIRY_NAME_MAX,
  email: ENQUIRY_EMAIL_MAX,
  phone: RENTAL_PHONE_MAX,
  moveIn: 10,
  people: 3,
  rentedBefore: RENTAL_TEXT_MAX,
  references: RENTAL_TEXT_MAX,
  income: RENTAL_INCOME_MAX,
} as const satisfies Record<Exclude<keyof RentalApplicationInput, "creditCheckOk">, number>

const applyToRentFn = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data")
    const boxes = Object.fromEntries(
      (Object.keys(APPLY_BOXES) as (keyof typeof APPLY_BOXES)[]).map((box) => [box, text(data.get(box), APPLY_BOXES[box])])
    ) as Record<keyof typeof APPLY_BOXES, string>
    return {
      propertyId: text(data.get("propertyId"), 36),
      input: { ...boxes, creditCheckOk: data.get("creditCheckOk") === "yes" } satisfies RentalApplicationInput,
      // One more than is taken, so sending too many is refused in words and never cut short without a word.
      files: data
        .getAll("files")
        .filter((file): file is File => file instanceof File && file.size > 0)
        .slice(0, RENTAL_FILES_MOST + 1),
      trapped: text(data.get(RENTAL_APPLY_TRAP), 10).trim().length > 0,
      humanCheckToken: text(data.get("humanCheckToken"), 4096),
    }
  })
  .handler(async ({ data }): Promise<RentalApplyResult> => {
    requireAppOrigin()
    const site = await siteShowingRealEstate()
    if (!site || !data.propertyId) return { sent: false, problem: RENTAL_APPLY_CLOSED }
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trapped) return { sent: true, mailed: true }
    await enforceHumanCheck(data.humanCheckToken || undefined)
    return applyToRent(
      site,
      data.propertyId,
      data.input,
      await visitor(),
      data.files.map((file) => ({
        name: file.name,
        size: file.size,
        bytes: async () => new Uint8Array(await file.arrayBuffer()),
      }))
    )
  })

/** Sends one rental application, with its files when there are any. */
export function sendRentalApplication(
  input: RentalApplicationInput & { propertyId: string; files: File[]; trap: string; humanCheckToken?: string }
) {
  const data = new FormData()
  data.set("propertyId", input.propertyId)
  for (const box of Object.keys(APPLY_BOXES) as (keyof typeof APPLY_BOXES)[]) data.set(box, input[box])
  data.set("creditCheckOk", input.creditCheckOk ? "yes" : "no")
  for (const file of input.files) data.append("files", file)
  data.set(RENTAL_APPLY_TRAP, input.trap)
  if (input.humanCheckToken) data.set("humanCheckToken", input.humanCheckToken)
  return applyToRentFn({ data })
}

const myEnquiriesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<{ enquiries: MyEnquiry[]; propertiesOn: boolean }> => {
    const siteId = await dashboardSiteId(context.user)
    if (!siteId) return { enquiries: [], propertiesOn: false }
    const [enquiries, showing] = await Promise.all([myEnquiries(siteId, context.user.id), siteShowingRealEstate()])
    return { enquiries, propertiesOn: showing !== null }
  })

/**
 * The properties this account asked about while signed in, on its own
 * site, and whether the Real estate page is there to link to.
 */
export function loadMyEnquiries() {
  return myEnquiriesFn()
}
