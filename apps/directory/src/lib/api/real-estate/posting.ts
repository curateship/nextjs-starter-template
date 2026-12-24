import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import type { CustomSection } from "@/lib/directory/custom-fields"
import { wallClockAt } from "@/lib/events/event-time"
import { CONFIRM_RESENDS_PER_HOUR, POST_PHOTOS_MAX, POST_TRAP, postPhotoProblem } from "@/lib/real-estate/post-a-property"
import {
  dayText,
  DEALS,
  END_REASON_LABELS,
  priceText,
  REAL_ESTATE_EMAIL_MAX,
  REAL_ESTATE_POSTER_NAME_MAX,
  REAL_ESTATE_TITLE_MAX,
  type Deal,
  type RealEstateDetails,
  type RealEstateStatus,
} from "@/lib/real-estate/real-estate-fields"
import { realEstateDetailsSchema } from "@/lib/real-estate/real-estate-input"
import { feeText, UNPAID_DAYS, type PostingTerms } from "@/lib/real-estate/real-estate-settings"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { enforceHumanCheck, getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { listCustomSections } from "@/server/directory/custom-sections"
import { visitorSite, type VisitorSite } from "@/server/directory/public"
import { siteTimeZone } from "@/server/directory/settings"
import { getStorageSettingsStatus } from "@/server/media/storage-settings"
import { tellPosterAboutPayment } from "@/server/real-estate/decisions"
import { listRealEstateKinds } from "@/server/real-estate/kinds"
import { siteNeighbourhoods } from "@/server/real-estate/neighbourhoods"
import { confirmPostingPayment, postingTermsFor, startPostingCheckout } from "@/server/real-estate/posting-fee"
import { siteTakingProperties, tellAdminsAboutPostedProperty } from "@/server/real-estate/posting-site"
import { findRealEstate } from "@/server/real-estate/real-estate"
import { mailConfirmRealEstate } from "@/server/real-estate/real-estate-mail"
import {
  confirmUrlFor,
  endPostedRealEstate,
  forgetPostedRealEstate,
  hidePostedSoldRealEstate,
  postRealEstate,
  realEstateByManageLink,
  resendConfirmLink,
  resendPostedRealEstate,
  withdrawPostedRealEstate,
} from "@/server/real-estate/submissions"

/**
 * The doors of Post a property and of a poster's private page (task
 * real-estate/01, Parts 12 and 13). All work with no account, and each is
 * written down in `src/app/open-endpoints.ts` with its reason.
 */

export type PostPropertyForm = {
  siteName: string
  kinds: { id: string; name: string }[]
  neighbourhoods: { id: string; name: string }[]
  sections: CustomSection[]
  /** What posting costs, for sale and for rent. A deal that is `full` has no price and is not offered. */
  terms: Record<Deal, PostingTerms>
  /** False while the site has no file storage, and then the form has no photos. */
  photosAllowed: boolean
  humanCheckSiteKey: string | null
}

const readFormFn = createServerFn({ method: "GET" }).handler(async (): Promise<PostPropertyForm | null> => {
  const site = await siteTakingProperties()
  if (!site) return null
  const [kinds, neighbourhoods, sections, storage, ...terms] = await Promise.all([
    listRealEstateKinds(site.id),
    siteNeighbourhoods(site.id),
    listCustomSections(site.id, undefined, "property"),
    getStorageSettingsStatus(),
    ...DEALS.map((deal) => postingTermsFor(site.id, "form", deal)),
  ])
  // No price, or no Stripe keys: the form is off, and its page does not exist.
  if (!terms.some((each) => each.kind === "pays")) return null
  return {
    siteName: site.name,
    kinds: kinds.map((kind) => ({ id: kind.id, name: kind.name })),
    neighbourhoods: neighbourhoods.map((each) => ({ id: each.id, name: each.name })),
    sections,
    terms: { sale: terms[0]!, rent: terms[1]! },
    photosAllowed: storage.ready,
    humanCheckSiteKey: getHumanCheckSiteKey(),
  }
})

/** What the Post a property page needs to draw itself, or null when the Real estate page is closed. */
export function loadPostPropertyForm() {
  return readFormFn()
}

type Posted = { sent: true; email: string } | { sent: false; problem: string }

const postFn = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data")
    const text = (name: string, max: number) => {
      const value = data.get(name)
      return typeof value === "string" ? value.slice(0, max) : ""
    }
    let details: unknown = null
    try {
      details = JSON.parse(text("details", 200_000))
    } catch {
      // Left null, and refused in words below.
    }
    return {
      details: realEstateDetailsSchema.safeParse(details),
      posterName: text("posterName", REAL_ESTATE_POSTER_NAME_MAX),
      posterEmail: text("posterEmail", REAL_ESTATE_EMAIL_MAX),
      owns: data.get("owns") === "yes",
      // One more than the limit, so a longer list is refused in words and not cut.
      photos: data
        .getAll("photos")
        .filter((photo): photo is File => photo instanceof File && photo.size > 0)
        .slice(0, POST_PHOTOS_MAX + 1),
      trapped: text(POST_TRAP, 200).trim().length > 0,
      humanCheckToken: text("humanCheckToken", 4096) || undefined,
    }
  })
  .handler(async ({ data }): Promise<Posted> => {
    // No guard can say "anybody, but only from our own pages", so this is
    // the same check every guarded POST runs.
    requireAppOrigin()
    const site = await siteTakingProperties()
    if (!site) return { sent: false, problem: "This site is not taking properties right now." }
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trapped) return { sent: true, email: data.posterEmail }
    await enforceHumanCheck(data.humanCheckToken)
    if (!data.details.success) {
      return { sent: false, problem: data.details.error.issues[0]?.message ?? "Check the form and send it again." }
    }
    // Refused before their bytes are copied out of the request.
    const wrong = data.photos.map((photo) => postPhotoProblem(photo)).find(Boolean)
    if (wrong) return { sent: false, problem: wrong }
    if (data.photos.length && !(await getStorageSettingsStatus()).ready) {
      return { sent: false, problem: "This site can't take photos right now. Send the property without them." }
    }
    const photos = await Promise.all(
      data.photos.map(async (photo) => ({
        name: photo.name,
        type: photo.type,
        bytes: new Uint8Array(await photo.arrayBuffer()),
      }))
    )
    const result = await postRealEstate(
      site.id,
      { details: data.details.data, posterName: data.posterName, posterEmail: data.posterEmail, owns: data.owns, photos },
      { ip: requestIp() }
    )
    if (result.outcome === "refused") return { sent: false, problem: result.problem }
    if (result.outcome === "sent") {
      try {
        await mailConfirmRealEstate({
          site,
          property: { workspaceId: site.id, title: result.title, deal: data.details.data.deal },
          to: result.email,
          confirmUrl: confirmUrlFor(site.url, result.token),
        })
      } catch (error) {
        // Without the email it can never be confirmed, so it is taken back and the form says so.
        console.warn(
          `[directory real estate] a confirming email was not sent: ${error instanceof Error ? error.message : String(error)}`
        )
        await forgetPostedRealEstate(site.id, result.id)
        return {
          sent: false,
          problem: "We could not email you the link that confirms your address. Please try again in a few minutes.",
        }
      }
    }
    return { sent: true, email: data.posterEmail.trim().toLowerCase() }
  })

/** Sends one property with its photos. A refusal comes back as words for the person. */
export function postProperty(input: {
  details: RealEstateDetails
  posterName: string
  posterEmail: string
  owns: boolean
  photos: File[]
  trap: string
  humanCheckToken?: string
}) {
  const data = new FormData()
  data.set("details", JSON.stringify(input.details))
  data.set("posterName", input.posterName)
  data.set("posterEmail", input.posterEmail)
  data.set("owns", input.owns ? "yes" : "no")
  for (const photo of input.photos) data.append("photos", photo)
  data.set(POST_TRAP, input.trap)
  if (input.humanCheckToken) data.set("humanCheckToken", input.humanCheckToken)
  return postFn({ data })
}

const resendConfirmFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email: z.string().min(3).max(REAL_ESTATE_EMAIL_MAX), title: z.string().min(1).max(REAL_ESTATE_TITLE_MAX) }))
  .handler(async ({ data }): Promise<{ sent: true } | { sent: false; problem: string }> => {
    requireAppOrigin()
    const site = await siteTakingProperties()
    if (!site) return { sent: false, problem: "This site is not taking properties right now." }
    try {
      // Counted before anything is looked up, so the limit says nothing about who has posted either.
      await enforceRateLimit(`real-estate-confirm-again:${site.id}:${data.email.trim().toLowerCase()}`, {
        maxAttempts: CONFIRM_RESENDS_PER_HOUR,
        windowSeconds: 60 * 60,
      })
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error
      return {
        sent: false,
        problem: `That email was sent ${CONFIRM_RESENDS_PER_HOUR} times in the last hour. Check your spam folder, or try again in an hour.`,
      }
    }
    await resendConfirmLink(site, data)
    // The same answer whether or not a property was waiting for that address.
    return { sent: true }
  })

/** A new "confirm your email" link for a property just sent, for a poster whose first one never came. */
export function resendPropertyConfirm(input: { email: string; title: string }) {
  return resendConfirmFn({ data: input })
}

/** What somebody sees for a fault of the form. A refusal comes back as words of its own. */
export function getPostPropertyErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  return message.includes("HUMAN_CHECK_FAILED")
    ? "We could not confirm you are a person. Please try again."
    : "Your property could not be sent. Please try again."
}

// ---------------------------------------------------------------------------
// The private page
// ---------------------------------------------------------------------------

/** What a poster with no account sees on their private page. Never the admin's side of anything. */
export type ManagedProperty = {
  title: string
  deal: Deal
  status: RealEstateStatus
  price: string
  /** Where it is on the site, while it is up or ended. Empty before that. */
  pageUrl: string
  /** One or two sentences saying where it stands. */
  words: string[]
  /** "$40" while it waits to be paid for. */
  toPay: string
  /** It is sold or rented and still shown as that on the site, so the poster can stop showing it. */
  shownAsEnded: boolean
}

const linkInput = z.object({ p: z.string().min(1).max(36), t: z.string().min(1).max(200) })

async function managed(site: VisitorSite, input: { p: string; t: string }): Promise<ManagedProperty | null> {
  const property = await realEstateByManageLink(site.id, input.p, input.t)
  if (!property) return null
  const timeZone = await siteTimeZone(site.id)
  const day = (moment: Date | null) => (moment ? dayText(wallClockAt(timeZone, moment).slice(0, 10)) : "")
  const toPay =
    property.status === "unpaid" && property.feeCents && property.feeCurrency
      ? feeText(property.feeCents, property.feeCurrency)
      : ""
  const words: Record<RealEstateStatus, string[]> = {
    unconfirmed: ["Open the link in the email we sent you, and it goes to the admin."],
    waiting: [`${site.name}'s admin reads each property before it goes up. You will get an email with the answer.`],
    unpaid: [
      `It was approved. It goes up as soon as it is paid for, and it costs ${toPay}.`,
      `If it is not paid within ${UNPAID_DAYS} days of the approval, it comes off the list and nothing is charged.`,
    ],
    active: [`It is on ${site.name} until ${day(property.endsAt)}. A week before that we email you a way to keep it up.`],
    ended: [
      `${property.endReason ? END_REASON_LABELS[property.endReason] : "Ended"}${property.endedAt ? ` on ${day(property.endedAt)}` : ""}. It is no longer on the Real estate page.`,
    ],
    refused: [
      "It was not approved, so it is not on the site.",
      ...(property.reviewNote ? [`The admin wrote: ${property.reviewNote}`] : []),
    ],
    draft: ["It was approved and then not paid for, so it is not on the site. Send it again and it will be read again."],
  }
  return {
    title: property.title,
    deal: property.deal,
    status: property.status,
    price: priceText(property),
    pageUrl: property.status === "active" || property.status === "ended" ? `${site.url}/real-estate/${property.slug}` : "",
    words: words[property.status],
    toPay,
    shownAsEnded: property.status === "ended" && property.showAsEnded,
  }
}

const readManagedFn = createServerFn({ method: "GET" })
  .inputValidator(linkInput)
  .handler(async ({ data }): Promise<ManagedProperty | null> => {
    const site = await visitorSite()
    return site ? managed(site, data) : null
  })

/** The property a private link opens, or null for a link that no longer works. Reading it changes nothing. */
export function loadManagedProperty(input: { p: string; t: string }) {
  return readManagedFn({ data: input })
}

/** `withdrawn` says the property is gone because its poster took it back, not because the link is a bad one. */
export type ManageAnswer = { property: ManagedProperty | null; problem?: string; payUrl?: string; withdrawn?: boolean }

const MANAGE_ACTIONS = ["done", "down", "pay", "resend", "hide", "withdraw"] as const
export type ManageAction = (typeof MANAGE_ACTIONS)[number]

const manageFn = createServerFn({ method: "POST" })
  .inputValidator(
    linkInput.extend({
      action: z.enum(MANAGE_ACTIONS),
      showAsEnded: z.boolean().optional(),
    })
  )
  .handler(async ({ data }): Promise<ManageAnswer> => {
    requireAppOrigin()
    const site = await visitorSite()
    const property = site ? await realEstateByManageLink(site.id, data.p, data.t) : null
    if (!site || !property) return { property: null }
    let problem: string | undefined
    if (data.action === "pay") {
      const checkout = await startPostingCheckout(site, property.id, "post", {
        email: property.posterEmail,
        cancelUrl: `${site.url}/real-estate/manage?${new URLSearchParams({ p: data.p, t: data.t }).toString()}`,
      })
      if (checkout.outcome === "pay") return { property: await managed(site, data), payUrl: checkout.url }
      if (checkout.outcome === "refused") problem = checkout.problem
    } else if (data.action === "resend") {
      const again = await resendPostedRealEstate(site.id, data.p, data.t)
      if (again.sent) {
        await tellAdminsAboutPostedProperty({
          workspaceId: site.id,
          id: property.id,
          title: property.title,
          deal: property.deal,
          posterName: property.posterName,
        })
      } else problem = again.problem
    } else if (data.action === "withdraw") {
      const taken = await withdrawPostedRealEstate(site.id, data.p, data.t)
      if (taken.withdrawn) return { property: null, withdrawn: true }
      problem = taken.problem
    } else if (data.action === "hide") {
      await hidePostedSoldRealEstate(site.id, data.p, data.t)
    } else {
      const ended = await endPostedRealEstate(site.id, data.p, data.t, {
        how: data.action,
        showAsEnded: data.showAsEnded === true,
      })
      if (!ended.ended) problem = ended.problem
    }
    return { property: await managed(site, data), problem }
  })

/** One button of the private page: mark it sold or rented, take it down, pay for it, send it again, withdraw it, or stop showing it as sold. */
export function manageMyProperty(input: {
  p: string
  t: string
  action: ManageAction
  showAsEnded?: boolean
}) {
  return manageFn({ data: input })
}

// ---------------------------------------------------------------------------
// Coming back from the payment
// ---------------------------------------------------------------------------

export type PaidPage =
  | { state: "up"; title: string; kept: boolean; endDay: string; pageUrl: string }
  /** Stripe has not finished taking the payment yet. */
  | { state: "waiting" }
  | { state: "unknown" }

const paidFn = createServerFn({ method: "GET" })
  .inputValidator(z.object({ s: z.string().regex(/^cs_(?:test_|live_)?[A-Za-z0-9]+$/).max(255) }))
  .handler(async ({ data }): Promise<PaidPage> => {
    const site = await visitorSite()
    if (!site) return { state: "unknown" }
    // Every try asks Stripe with the site's own key, so one visitor gets a
    // fair number an hour. Stripe's own message still puts a paid property up.
    try {
      await enforceRateLimit(`real-estate-paid:${site.id}:${requestIp()}`, { maxAttempts: 30, windowSeconds: 60 * 60 })
    } catch (error) {
      if (error instanceof RateLimitError) return { state: "unknown" }
      throw error
    }
    const payment = await confirmPostingPayment(site.id, data.s)
    if (payment.outcome === "waiting") return { state: "waiting" }
    if (payment.outcome !== "up") return { state: "unknown" }
    await tellPosterAboutPayment(payment)
    const property = await findRealEstate(site.id, payment.propertyId)
    if (!property?.endsAt) return { state: "unknown" }
    const timeZone = await siteTimeZone(site.id)
    return {
      state: "up",
      title: property.title,
      kept: payment.kept,
      endDay: dayText(wallClockAt(timeZone, property.endsAt).slice(0, 10)),
      pageUrl: `${site.url}/real-estate/${property.slug}`,
    }
  })

/** Asks Stripe whether the payment the poster came back from went through, and puts the property up once. */
export function loadPaidPage(sessionId: string) {
  return paidFn({ data: { s: sessionId } })
}
