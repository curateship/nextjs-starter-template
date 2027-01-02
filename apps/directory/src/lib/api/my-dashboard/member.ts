import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import { DEFAULT_SITE_TIME_ZONE, wallClockAt } from "@/lib/events/event-time"
import { APPLICATION_ALREADY_GONE, SEAT_ALREADY_GONE } from "@/lib/my-dashboard/sentences"
import { requireAppOrigin } from "@/server/auth/origin"
import { enforceRateLimit } from "@/server/auth/rate-limit"
import { myAwardVotes, type MyAwardVotes } from "@/server/directory/awards"
import { directoryMapDisplayKey, siteTimeZone } from "@/server/directory/settings"
import { giveUpMySeat, mySignUps, type MySignUp } from "@/server/events/sign-ups"
import { claimMyOfferedSeat, type ClaimOutcome } from "@/server/events/waiting-list"
import { userGet, userPost } from "@/server/guards"
import { withdrawMyApplication } from "@/server/jobs/applications"
import { siteForJobs } from "@/server/jobs/site"
import { memberChoices, saveMemberChoices } from "@/server/my-dashboard/choices"
import { MEMBER_EMAILS, memberEmails, setMemberEmail, type MemberEmail, type MemberEmails, type MemberEmailSwitch } from "@/server/my-dashboard/emails"
import { myOverview, type MyOverview } from "@/server/my-dashboard/overview"
import { mySentIn, type MyClaim, type SentIn } from "@/server/my-dashboard/sent-in"
import { mySentMessages, type MySentMessage } from "@/server/my-dashboard/sent-messages"
import { confirmedEmail, dashboardSiteId } from "@/server/my-dashboard/who"
import { createNewsletterSignUp, newsletterCanSend, sendNewsletterConfirmation } from "@/server/newsletter/sign-ups"
import { myDealCodes, type MyDealCode } from "@/server/promotions/claims"
import { myFollows, setFollowing, type MyFollow } from "@/server/promotions/follows"
import { cancelMyViewing, myViewings } from "@/server/real-estate/viewings"
import type { CustomShellUser } from "@/server/schema"

import { createErrorMessage } from "../error-message"

/**
 * The member dashboard's doors (task directory/52). Each one answers for the
 * signed-in account and its own site, and what was saved by email is matched
 * by that account's confirmed one (`server/my-dashboard/who.ts`).
 */

export type {
  ClaimOutcome,
  MemberEmail,
  MemberEmails,
  MemberEmailSwitch,
  MyAwardVotes,
  MyClaim,
  MyDealCode,
  MyFollow,
  MyOverview,
  MySentMessage,
  MySignUp,
  SentIn,
}
export type MyViewing = Awaited<ReturnType<typeof myViewings>>[number]

const SENTENCES = [SEAT_ALREADY_GONE, APPLICATION_ALREADY_GONE]

export const getMemberErrorMessage = createErrorMessage(
  {
    ...Object.fromEntries(SENTENCES.map((sentence) => [sentence, sentence])),
    RATE_LIMITED: "That is a lot of tries in a short time. Please wait a few minutes and try again.",
  },
  "That did not go through. Please try again."
)

const id = z.string().min(1).max(36)

/** The account's site, for a door that changes something. Only an admin somewhere with no site has none. */
async function siteOf(user: Pick<CustomShellUser, "siteId">): Promise<string> {
  const siteId = await dashboardSiteId(user)
  if (!siteId) throw new Error("There is no site at this address.")
  return siteId
}

const overviewFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(({ context }): Promise<MyOverview> => myOverview(context.user))

/** What Overview adds to the pages it sums up. */
export function loadMyOverview() {
  return overviewFn()
}

const codesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<MyDealCode[]> => {
    const [siteId, email] = [await dashboardSiteId(context.user), confirmedEmail(context.user)]
    return siteId && email ? myDealCodes(siteId, email) : []
  })

/** The deal codes claimed with this account's email. */
export function loadMyDealCodes() {
  return codesFn()
}

export type MySignUps = {
  signUps: MySignUp[]
  /** The zone their times are in. */
  timeZone: string
  /** The site's own address, for the link a calendar keeps. */
  siteUrl: string
}

const signUpsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<MySignUps> => {
    const [siteId, email] = [await dashboardSiteId(context.user), confirmedEmail(context.user)]
    if (!siteId) return { signUps: [], timeZone: DEFAULT_SITE_TIME_ZONE, siteUrl: "" }
    const [timeZone, site] = await Promise.all([siteTimeZone(siteId), siteForJobs(siteId)])
    return { signUps: email ? await mySignUps(siteId, email, timeZone) : [], timeZone, siteUrl: site.url }
  })

/** The events this account's email is signed up for, and the zone their times are in. */
export function loadMySignUps() {
  return signUpsFn()
}

const giveUpSeatFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ signUpId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    const email = confirmedEmail(context.user)
    if (!email) throw new Error(SEAT_ALREADY_GONE)
    await giveUpMySeat(await siteOf(context.user), email, data.signUpId)
  })

/** Gives up a seat, a place in line or an offer. */
export function giveUpSeat(signUpId: string) {
  return giveUpSeatFn({ data: { signUpId } })
}

const takeSeatFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ signUpId: id }))
  .handler(async ({ data, context }): Promise<ClaimOutcome> => {
    const email = confirmedEmail(context.user)
    return email ? claimMyOfferedSeat(await siteOf(context.user), email, data.signUpId) : { outcome: "unknown" }
  })

/** Takes a seat that came free and is being held for this account. */
export function takeOfferedSeat(signUpId: string) {
  return takeSeatFn({ data: { signUpId } })
}

const sentInFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<{ sentIn: SentIn[]; votes: MyAwardVotes[] }> => {
    const [siteId, email] = [await dashboardSiteId(context.user), confirmedEmail(context.user)]
    if (!siteId || !email) return { sentIn: [], votes: [] }
    const [sentIn, votes] = await Promise.all([mySentIn(siteId, email), myAwardVotes(siteId, email)])
    return { sentIn, votes }
  })

/** What this account sent the site, and the awards it voted in. */
export function loadMySentIn() {
  return sentInFn()
}

const followsFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<MyFollow[]> => {
    const siteId = await dashboardSiteId(context.user)
    return siteId ? myFollows(siteId, context.user.id, wallClockAt(await siteTimeZone(siteId), new Date())) : []
  })

/** The places this account follows. */
export function loadMyFollows() {
  return followsFn()
}

const unfollowFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ listingId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    // Letting go always works. The button on a listing's page goes with the Deals page, and this does not.
    await setFollowing(await siteOf(context.user), context.user.id, { listingId: data.listingId, following: false })
  })

export function unfollowPlace(listingId: string) {
  return unfollowFn({ data: { listingId } })
}

const mapKeyFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<string | null> => {
    const siteId = await dashboardSiteId(context.user)
    return siteId ? directoryMapDisplayKey(siteId) : null
  })

/** The key the map on Saved is drawn with, or null on a site with none. */
export function loadMySavedMapKey() {
  return mapKeyFn()
}

const askedFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<{ viewings: MyViewing[]; messages: MySentMessage[] }> => {
    const siteId = await dashboardSiteId(context.user)
    if (!siteId) return { viewings: [], messages: [] }
    const email = confirmedEmail(context.user)
    const [viewings, messages] = await Promise.all([
      myViewings(siteId, context.user.id, email),
      email ? mySentMessages(siteId, email) : [],
    ])
    return { viewings, messages }
  })

/** The viewings this account booked and the messages it sent, for Enquiries. */
export function loadMyViewingsAndMessages() {
  return askedFn()
}

const cancelViewingFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ bookingId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    const site = await siteForJobs(await siteOf(context.user))
    // One that is already gone leaves the page right, so it is no error.
    await cancelMyViewing(site, data.bookingId, { userId: context.user.id, email: confirmedEmail(context.user) })
  })

/** Cancels a viewing, which emails whoever posted the property. */
export function cancelMyBooking(bookingId: string) {
  return cancelViewingFn({ data: { bookingId } })
}

const withdrawFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ applicationId: id }))
  .handler(async ({ data, context }): Promise<void> => {
    await withdrawMyApplication(await siteOf(context.user), context.user.id, data.applicationId)
  })

/** Takes an application back, with its résumé. */
export function withdrawApplication(applicationId: string) {
  return withdrawFn({ data: { applicationId } })
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export type MyProfileChoices = MemberEmails & { nameOnLists: boolean; siteName: string }

const choicesFn = createServerFn({ method: "GET" })
  .middleware([userGet])
  .handler(async ({ context }): Promise<MyProfileChoices | null> => {
    const siteId = await dashboardSiteId(context.user)
    if (!siteId) return null
    const [emails, choices, site] = await Promise.all([
      memberEmails(siteId, context.user, confirmedEmail(context.user)),
      memberChoices(siteId, context.user.id),
      siteForJobs(siteId),
    ])
    return { ...emails, nameOnLists: choices.nameOnLists, siteName: site.name }
  })

/** The emails this account gets and whether its name is on its public lists. */
export function loadMyProfileChoices() {
  return choicesFn()
}

const nameOnListsFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ on: z.boolean() }))
  .handler(async ({ data, context }): Promise<void> => {
    await saveMemberChoices(await siteOf(context.user), context.user.id, { nameOnLists: data.on })
  })

/** Shows or hides this account's name and photo on its public lists page. */
export function showNameOnLists(on: boolean) {
  return nameOnListsFn({ data: { on } })
}

const switchEmailFn = createServerFn({ method: "POST" })
  .middleware([userPost])
  .inputValidator(z.object({ email: z.enum(MEMBER_EMAILS), on: z.boolean() }))
  .handler(async ({ data, context }): Promise<{ confirmSent: boolean }> => {
    const siteId = await siteOf(context.user)
    const email = confirmedEmail(context.user)
    if (data.email !== "newsletter" || !data.on) {
      await setMemberEmail(siteId, context.user, email, data)
      return { confirmSent: false }
    }
    // The same consent signing up needs: an email goes out, and the click in it is what subscribes them.
    requireAppOrigin()
    if (!email || !(await newsletterCanSend(siteId))) throw new Error("This site has no newsletter.")
    await enforceRateLimit(`newsletter-email:${siteId}:${email}`, { maxAttempts: 3, windowSeconds: 60 * 60 })
    const site = await siteForJobs(siteId)
    await sendNewsletterConfirmation(site, await createNewsletterSignUp(siteId, { email, source: "Member dashboard" }))
    return { confirmSent: true }
  })

/** Switches one email. The newsletter starts only from the link in the email this sends. */
export function switchMemberEmail(email: MemberEmail, on: boolean) {
  return switchEmailFn({ data: { email, on } })
}
