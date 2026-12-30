import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"

import {
  PERSON_EMAIL_MAX,
  PERSON_LINK_MAX,
  PERSON_NAME_MAX,
  PERSON_PHONE_MAX,
  PERSON_PLACE_ADDRESS_MAX,
  PERSON_PLACE_NAME_MAX,
  PERSON_TAGLINE_MAX,
} from "@/lib/directory-people/person-fields"
import {
  SITE_SUGGESTIONS_PER_HOUR,
  SUGGESTION_RESENDS_PER_HOUR,
  SUGGESTIONS_PER_EMAIL,
  SUGGESTIONS_PER_HOUR,
} from "@/lib/directory-people/suggest-a-person"
import { POST_TRAP, postPhotoProblem } from "@/lib/real-estate/post-a-property"
import { requestIp, requireAppOrigin } from "@/server/auth/origin"
import { enforceRateLimit, RateLimitError } from "@/server/auth/rate-limit"
import { enforceHumanCheck, getHumanCheckSiteKey } from "@/server/auth/turnstile"
import { emailedAnswer } from "@/server/directory-people/answer-email"
import {
  createPersonSuggestion,
  deletePersonSuggestion,
  findPersonSuggestion,
  forgetPersonSuggestion,
  resendPersonSuggestion,
  reviewPersonSuggestion,
  rolesToSuggest,
  type PersonSuggestion,
} from "@/server/directory-people/suggestions"
import { siteTakingSuggestions } from "@/server/directory-people/visitor-site"
import { sendDirectoryEmail } from "@/server/directory/mail"
import type { VisitorSite } from "@/server/directory/public"
import { adminGet, adminPost } from "@/server/guards"
import { getStorageSettingsStatus } from "@/server/media/storage-settings"
import { readerSiteUrl } from "@/server/posts/own-links"
import { workspaceIdForRequest } from "@/server/workspaces/for-request"

export type { PersonSuggestion }

/**
 * Suggest a person (task people/01, Part 52): the public form's doors, which
 * work with no account and are each written down in
 * `src/app/open-endpoints.ts`, and the admin's answer.
 */

export type SuggestPersonForm = {
  siteName: string
  roles: { id: string; name: string }[]
  /** False while the site has no file storage, and then "This is me" has no photo. */
  photosAllowed: boolean
  /** Whether the place box offers this site's listings. */
  listingsOpen: boolean
  humanCheckSiteKey: string | null
}

const readFormFn = createServerFn({ method: "GET" }).handler(async (): Promise<SuggestPersonForm | null> => {
  const open = await siteTakingSuggestions()
  if (!open) return null
  const [roles, storage] = await Promise.all([rolesToSuggest(open.site.id), getStorageSettingsStatus()])
  // Everybody needs a role to be published, so with none there is nothing to pick.
  if (!roles.length) return null
  return {
    siteName: open.site.name,
    roles,
    photosAllowed: storage.ready,
    listingsOpen: open.view.directoryOpen,
    humanCheckSiteKey: getHumanCheckSiteKey(),
  }
})

/** What the form needs to draw itself, or null while it is closed. */
export function loadSuggestPersonForm() {
  return readFormFn()
}

export type SuggestAnswer = { sent: true } | { sent: false; problem: string }

const CLOSED: SuggestAnswer = { sent: false, problem: "This site is not taking suggestions right now." }

/** The confirming email, sent from the site's own address. Throws when it can't go. */
async function emailConfirmLink(site: VisitorSite, sent: { contactEmail: string; token: string; personName: string }) {
  await sendDirectoryEmail({
    workspaceId: site.id,
    to: sent.contactEmail,
    subject: `Confirm what you sent about ${sent.personName}`,
    lines: [
      `Somebody, and we hope it was you, sent ${sent.personName} to ${site.name}.`,
      "Click the button to confirm this address. Nobody looks at it until you do.",
      "If this was not you, ignore this email and nothing happens.",
    ],
    action: {
      label: "Confirm my email address",
      url: `${site.url}/api/directory-verify?kind=person-suggestion&token=${encodeURIComponent(sent.token)}`,
    },
  })
}

const hour = 60 * 60

/** Counts one try against three limits. A refusal is words for the visitor. */
async function countSuggestion(siteId: string, email: string): Promise<string | null> {
  const limits: [string, number, string][] = [
    [`person-suggest-ip:${siteId}:${requestIp()}`, SUGGESTIONS_PER_HOUR, "You have sent a lot in the last hour. Please try again later."],
    [
      `person-suggest-email:${siteId}:${email.trim().toLowerCase()}`,
      SUGGESTIONS_PER_EMAIL,
      "That email address has sent a lot in the last hour. Please try again later.",
    ],
    [`person-suggest-site:${siteId}`, SITE_SUGGESTIONS_PER_HOUR, "This site has had a lot of suggestions in the last hour. Please try again later."],
  ]
  for (const [key, maxAttempts, problem] of limits) {
    try {
      await enforceRateLimit(key, { maxAttempts, windowSeconds: hour })
    } catch (error) {
      if (error instanceof RateLimitError) return problem
      throw error
    }
  }
  return null
}

const suggestFn = createServerFn({ method: "POST" })
  .inputValidator((data) => {
    if (!(data instanceof FormData)) throw new Error("Expected form data")
    const text = (name: string, max: number) => {
      const value = data.get(name)
      return typeof value === "string" ? value.slice(0, max) : ""
    }
    const photo = data.get("photo")
    return {
      firstName: text("firstName", PERSON_NAME_MAX),
      lastName: text("lastName", PERSON_NAME_MAX),
      roleId: text("roleId", 36),
      listingSlug: text("listingSlug", 200),
      placeName: text("placeName", PERSON_PLACE_NAME_MAX),
      placeAddress: text("placeAddress", PERSON_PLACE_ADDRESS_MAX),
      website: text("website", PERSON_LINK_MAX),
      tagline: text("tagline", PERSON_TAGLINE_MAX),
      contactEmail: text("contactEmail", PERSON_EMAIL_MAX),
      phone: text("phone", PERSON_PHONE_MAX),
      thisIsMe: data.get("thisIsMe") === "yes",
      photo: photo instanceof File && photo.size > 0 ? photo : null,
      trapped: text(POST_TRAP, 200).trim().length > 0,
      humanCheckToken: text("humanCheckToken", 4096) || undefined,
    }
  })
  .handler(async ({ data }): Promise<SuggestAnswer> => {
    // No guard can say "anybody, but only from our own pages", so this is
    // the same check every guarded POST runs.
    requireAppOrigin()
    const open = await siteTakingSuggestions()
    if (!open) return CLOSED
    // A bot is told it worked, so it learns nothing, and nothing is kept.
    if (data.trapped) return { sent: true }
    await enforceHumanCheck(data.humanCheckToken)
    const { trapped: _trapped, humanCheckToken: _token, photo: file, ...typed } = data
    if (file && data.thisIsMe) {
      // Refused before its bytes are copied out of the request.
      const wrong = postPhotoProblem(file)
      if (wrong) return { sent: false, problem: wrong }
      if (!(await getStorageSettingsStatus()).ready) {
        return { sent: false, problem: "This site can't take photos right now. Send the form without it." }
      }
    }
    const { site } = open
    const busy = await countSuggestion(site.id, data.contactEmail)
    if (busy) return { sent: false, problem: busy }
    const photo =
      file && data.thisIsMe ? { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) } : null
    const result = await createPersonSuggestion(site.id, { ...typed, photo })
    if (result.outcome === "sent") {
      try {
        await emailConfirmLink(site, result)
      } catch (error) {
        // Without the email it can never be confirmed, so it is taken back and the form says so.
        console.warn(`[people] a confirming email was not sent: ${error instanceof Error ? error.message : String(error)}`)
        await forgetPersonSuggestion(site.id, result.id)
        return { sent: false, problem: "We could not email you the link that confirms your address. Please try again in a few minutes." }
      }
    }
    return { sent: true }
  })

export type SuggestedPerson = {
  firstName: string
  lastName: string
  roleId: string
  /** The address of a listing picked from this site, or "". */
  listingSlug: string
  placeName: string
  placeAddress: string
  website: string
  tagline: string
  contactEmail: string
  thisIsMe: boolean
  phone: string
  photo: File | null
  trap: string
  humanCheckToken?: string
}

/** Sends one person. A refusal comes back as words for the visitor. */
export function suggestPerson(input: SuggestedPerson) {
  const { photo, trap, thisIsMe, humanCheckToken, ...texts } = input
  const data = new FormData()
  for (const [key, value] of Object.entries(texts)) data.set(key, value)
  data.set("thisIsMe", thisIsMe ? "yes" : "no")
  data.set(POST_TRAP, trap)
  if (photo) data.set("photo", photo)
  if (humanCheckToken) data.set("humanCheckToken", humanCheckToken)
  return suggestFn({ data })
}

const resendFn = createServerFn({ method: "POST" })
  .inputValidator(z.object({ email: z.string().min(3).max(PERSON_EMAIL_MAX), name: z.string().min(1).max(PERSON_NAME_MAX * 2 + 1) }))
  .handler(async ({ data }): Promise<SuggestAnswer> => {
    requireAppOrigin()
    const open = await siteTakingSuggestions()
    if (!open) return CLOSED
    try {
      // Counted before anything is looked up, so the limit says nothing about who has sent one.
      await enforceRateLimit(`person-suggest-again:${open.site.id}:${data.email.trim().toLowerCase()}`, {
        maxAttempts: SUGGESTION_RESENDS_PER_HOUR,
        windowSeconds: hour,
      })
    } catch (error) {
      if (!(error instanceof RateLimitError)) throw error
      return {
        sent: false,
        problem: `That email was sent ${SUGGESTION_RESENDS_PER_HOUR} times in the last hour. Check your spam folder, or try again in an hour.`,
      }
    }
    const again = await resendPersonSuggestion(open.site.id, data)
    if (again) await emailConfirmLink(open.site, again)
    // The same answer whether or not one was waiting for that address.
    return { sent: true }
  })

/** A new link for one just sent, for somebody whose first one never came. */
export function resendSuggestPersonLink(input: { email: string; name: string }) {
  return resendFn({ data: input })
}

/** What a visitor sees for a fault of the form. The server's own refusals are sentences and pass through. */
export function getSuggestPersonErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : ""
  if (message.includes("HUMAN_CHECK_FAILED")) return "We could not confirm you are a person. Please try again."
  return SUGGEST_SENTENCES.has(message) ? message : "That could not be sent. Please try again."
}

/** The refusals `createPersonSuggestion` throws. Any other words are a fault, and stay off the page. */
const SUGGEST_SENTENCES = new Set([
  "Add a first or last name.",
  "That does not look like an email address.",
  "Pick what they do.",
  "That place is not on this site any more. Type its name instead.",
  "The photo could not be saved. Try again, or send the form without it.",
])

// ---------------------------------------------------------------------------
// The admin's side
// ---------------------------------------------------------------------------

const id = z.string().min(1).max(36)

const loadOneFn = createServerFn({ method: "GET" })
  .middleware([adminGet])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => findPersonSuggestion(await workspaceIdForRequest(context.user.id), data.id))

export function loadPersonSuggestion(suggestionId: string) {
  return loadOneFn({ data: { id: suggestionId } })
}

const decideFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(
    z.object({ id, decision: z.enum(["approve", "reject"]), note: z.string().max(500).optional(), alreadyHereId: id.optional() })
  )
  .handler(async ({ data, context }): Promise<{ emailed: boolean; person: { id: string; published: boolean } | null }> => {
    const site = await workspaceIdForRequest(context.user.id)
    const answered = await reviewPersonSuggestion(site, data.id, { ...data, reviewerId: context.user.id })
    const { personName, person, thisIsMe, note, pointTo } = answered
    const url = await readerSiteUrl(site)
    const live = person?.published ?? false
    const lines = !person
      ? [`We are not adding ${personName} at the moment.`, note || "If you think this is a mistake, reply to this email."]
      : live
        ? [
            `Your page is on the site, and it is yours to look after.`,
            `Sign in or make an account with this email address (${answered.contactEmail}), then open My listings to change what the page says.`,
            note,
          ]
        : thisIsMe
          ? ["What you sent was accepted. Your page goes up once we have finished it.", note]
          : [`What you sent about ${personName} was accepted. The page goes up once we have finished it.`, note]
    return {
      person: person && { id: person.id, published: person.published },
      emailed: await emailedAnswer({
        workspaceId: site,
        to: answered.contactEmail,
        subject: live ? "Your page is up" : `About ${personName}`,
        lines: lines.filter(Boolean),
        action: live && person ? { label: "Open My listings", url: `${url}/my-listings` } : (pointTo ?? undefined),
      }),
    }
  })

/** `person` is who it became, or null when it was turned down. `alreadyHereId` is the person a rejected sender is pointed to. */
export function decidePersonSuggestion(input: { id: string; decision: "approve" | "reject"; note?: string; alreadyHereId?: string }) {
  return decideFn({ data: input })
}

const deleteFn = createServerFn({ method: "POST" })
  .middleware([adminPost])
  .inputValidator(z.object({ id }))
  .handler(async ({ data, context }) => deletePersonSuggestion(await workspaceIdForRequest(context.user.id), data.id))

export function removePersonSuggestion(suggestionId: string) {
  return deleteFn({ data: { id: suggestionId } })
}
